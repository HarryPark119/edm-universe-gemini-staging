# EDM Universe editorial archive

Canonical research branch: `research/artist-archive`. Application development remains on `codex/discovery-pwa`; do not merge branches or edit application code from the research task.

- `research/artists/<artist_id>.md`: original English editorial manuscripts, including internal source records.
- `research/exports/<artist_id>.json`: verified APP_READY records only, each wrapped in the application's current archive schema (`schema_version: 1`, `artists: [...]`). Read the actual schema from the development branch before exporting.
- `research/progress/index.json`: editorial status and paths by stable ID.
- `research/visual-assets/<artist_id>.json`: optional asset rights evidence.

First milestone: one real verified artist, Seven Lions, saved and imported end to end; then ten, then 100. No fictional data in exports. No public deployment. Space is an optional reading mirror and must not block research. Read back each write and report the commit/path. An empty archive is not progress.
