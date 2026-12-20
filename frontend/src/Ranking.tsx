import { compact, type Contributions } from './journal'

export function Ranking({
  result,
  window,
  choose,
  page,
  change,
}: {
  result: Contributions | undefined
  window: string
  choose: (next: string) => void
  page: number
  change: (n: number) => void
}) {
  return (
    <section className="ranking" aria-label="Effort ranking">
      <div className="scope">
        {['week', 'lifetime'].map((w) => (
          <button
            key={w}
            aria-pressed={window === w}
            onClick={() => {
              choose(w)
              change(1)
            }}
          >
            {w === 'week' ? 'This week' : 'Since joining'}
          </button>
        ))}
      </div>
      <p>Total effort from each member’s activities.</p>
      {result && (
        <>
          <table aria-label="Members by effort">
            <thead>
              <tr>
                <th>Rank</th>
                <th>Member</th>
                <th>Effort</th>
              </tr>
            </thead>
            <tbody>
              {result.data.map((m, i) => (
                <tr key={i} className={m.self ? 'self' : ''}>
                  <td>{compact(m.rank)}</td>
                  <th scope="row">
                    <span aria-hidden className="initial">
                      {Array.from(m.name)[0]}
                    </span>
                    {m.name}
                    {m.self ? ' (you)' : ''}
                  </th>
                  <td aria-label={String(m.effort)}>{compact(m.effort)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {result.meta.last_page > 1 && (
            <div className="row pager">
              <button disabled={page <= 1} onClick={() => change(page - 1)}>
                Previous
              </button>
              {page} / {result.meta.last_page}
              <button
                disabled={page >= result.meta.last_page}
                onClick={() => change(page + 1)}
              >
                Next
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
