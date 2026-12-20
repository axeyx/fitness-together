<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\DB;

class Group extends Model
{
    public const EMBLEMS = ['summit' => 'Summit', 'sunrise' => 'Sunrise', 'trees' => 'Forest', 'waves' => 'Waves', 'flame' => 'Flame', 'leaf' => 'Leaf'];

    protected $hidden = ['goal_summary'];

    protected $fillable = ['name', 'timezone', 'emblem'];

    public function members()
    {
        return DB::table('group_memberships')->where('group_id', $this->id)->whereNull('left_at');
    }

    public function invitations()
    {
        return DB::table('group_invitations')->where('group_id', $this->id)->whereNull('used_at')->whereNull('revoked_at')->where('expires_at', '>', now());
    }
}
