<?php

namespace App\Services;

use App\Models\Group;
use App\Models\User;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

final class AccountDeletion
{
    public function __construct(private Membership $membership, private AppleIdentity $apple) {}

    public function erase(int $id): void
    {
        $this->eraseRecords($id, null);
    }

    public function withdraw(int $id, int $revision): void
    {
        $this->eraseRecords($id, $revision);
    }

    private function eraseRecords(int $id, ?int $withdrawRevision): void
    {
        $periods = DB::table('group_memberships')->where('user_id', $id);
        $ids = (clone $periods)->distinct()->pluck('group_id');
        $pending = DB::transaction(function () use ($id, $periods, $ids, $withdrawRevision) {
            // Lock before the first consistent read. Recheck the membership set under the user lock.
            Group::whereKey($ids)->orderBy('id')->lockForUpdate()->get();
            $user = User::lockForUpdate()->findOrFail($id);
            $history = (clone $periods)->lockForUpdate()->get();
            abort_if($history->pluck('group_id')->diff($ids)->isNotEmpty(), 409);
            if ($withdrawRevision !== null) {
                abort_unless($user->fitness_consented_at && $user->consent_revision === $withdrawRevision, 409);
            }
            if ($active = $history->firstWhere('left_at', null)) {
                $user = $this->membership->leave($user, $active->id);
            }
            $pending = null;
            if ($withdrawRevision === null && $user->apple_refresh_token) {
                $pending = DB::table('pending_revocations')->insertGetId([
                    'credential' => Crypt::encryptString($user->apple_refresh_token), 'created_at' => now(),
                ]);
            }
            DB::table('group_invitations')->where('creator_id', $id)->delete();
            DB::table('activity_requests')->where('user_id', $id)->delete();
            DB::table('activities')->where('user_id', $id)->delete();
            if ($withdrawRevision === null) {
                $user->tokens()->delete();
                $periods->delete();
                $user->delete();
            } else {
                $user->fitness_consented_at = null;
                $user->fitness_withdrawn_at = now()->format('Y-m-d H:i:s.u');
                $user->consent_revision++;
                $user->save();
            }
            foreach ($ids as $group) {
                Progression::rebuild($group, false);
            }

            return $pending;
        }, 3);
        logger()->info($withdrawRevision === null ? 'privacy.deleted' : 'privacy.consent_withdrawn');
        if ($pending) {
            $this->retry($pending);
        }
    }

    public function retry(int $id): bool
    {
        $query = DB::table('pending_revocations')->where('id', $id);
        try {
            $encrypted = $query->value('credential');
            if ($encrypted) {
                $this->apple->revoke(Crypt::decryptString($encrypted));
                $query->delete();
            }

            return true;
        } catch (\Throwable) {
            logger()->warning('privacy.revocation_pending');

            return false;
        }
    }
}
