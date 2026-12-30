# What happens when the computer in charge loses its lease?

When several computers run one agent, the computer in charge renews a short lease. If it loses the lease, it stops running scheduled jobs and giving permission to write. It has to win the lease again before it can take charge.

The original design allowed the server to wait up to five minutes before restarting if no other computer had taken over. The December 29, 2026 revision removes that extra wait. The usual restart rules still apply. A computer can request a role restart only once in fifteen minutes. It remembers the time on disk, so restarting the server does not reset the clock. If the computer returns to its original role while a restart is still waiting, it cancels the request.

Each time a computer loses its lease, it records what it could measure about the delay, its network connections and its attempts to regain the lease. A missing measurement stays unknown. These records help the agent investigate what happened. They do not give the computer permission to resume work.
