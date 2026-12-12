# BatCave Monitor privacy

BatCave Monitor reads resource and process activity on the computer where it is running. Settings, cached process metadata, and diagnostics stay on that computer. Workload history stays in memory for the current runtime session.

BatCave does not include analytics, advertising, telemetry upload, remote logging, or an account system. It contacts GitHub only when the user explicitly chooses **Check now** for an update.

Removing BatCave removes the application and its machine-wide Windows collector service. User-owned settings and local history follow the retention behavior documented in [Current-user state](current-user-state.md).

Questions and privacy requests can be filed through [BatCave support](https://github.com/TheGreenCedar/BatCave/issues).
