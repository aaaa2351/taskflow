# Tally (merged: Tally + Taskflow)

One local-first task manager built from two projects. No build step and no dependencies:
open `index.html` in a browser (or serve the folder with any static server).

```
index.html        app shell
css/styles.css    unified design system (tokens, 10 themes, components, responsive rules)
js/store.js       state, persistence, migration of old data, task/project/category actions
js/ui.js          DOM builder, icons, toasts, dialogs, task/project/category forms, task rows
js/views.js       the ten pages + route table
js/app.js         settings -> DOM, router, command palette, shortcuts, boot
```

## What came from where

| Area | Result |
|---|---|
| Look and feel | Tally's design language (type, cards, ring, spacing, motion) is the base. Taskflow's themes and sharp-corner option were added on top. |
| Themes | Auto (follows system) + Daylight, Midnight, Graphite, Forest, Rose, Slate, Ocean, Lavender, Warm Sand. Taskflow's "light"/"dark" map to Daylight/Graphite. |
| Accent | Six swatches plus a custom colour picker; text colour on the accent adapts for contrast. |
| Dashboard | Tally's progress ring and stats + Taskflow's 7-day chart and priority breakdown + project progress. |
| Tasks | Tally's quick add, status chips with counts, inline subtasks with progress bars, expand-by-default option + Taskflow's category/priority/project filters, five sort orders, list/grid layout, tags, duplicate. |
| Priority | None, Low, Medium, High, Urgent (Tally's 0-3 map across). |
| Repeating tasks | Taskflow's daily/weekly/monthly/yearly; completing creates the next one (also when the last subtask is ticked). |
| Deleting | Moves to Trash (Taskflow) with an Undo toast (Tally). Restore, delete forever and empty Trash are confirmed. |
| Views | Overview, Today (focus), Tasks, Upcoming, Calendar, Projects, Categories, Completed, Trash, Settings. |
| Calendar | Taskflow's month grid, plus a day panel so any day can be reviewed and added to (works on touch). |
| Projects | Tally's inline add + Taskflow's description, dates, status, deadline. Categories are a separate dimension. |
| Search | Always in the top bar (`/`), searches titles, notes, subtasks, tags, category and project. |
| Command palette | Taskflow's Ctrl/Cmd+K, extended with themes, toggles and export. |
| Keyboard | `N` new task, `/` search, `Ctrl/Cmd+K` palette, `Ctrl/Cmd+,` settings, `Esc` closes. |
| Data | JSON backup/restore (reads both old formats), CSV export (formula-injection safe), clear completed, clear all, reset. |
| Mobile | Tally's bottom tab bar + Taskflow's slide-in drawer (the "More" tab). Calendar switches to dots. |
| Desktop | Taskflow's collapsible sidebar. |

## Existing data

On first launch the app imports data stored by either original app (`tally.v1` and `taskmanager_*`
in localStorage) into the new `tally.v2` key and merges both if both exist. Old keys are left untouched.
Backups exported from either app can be restored from Settings.

## Notes

- Fonts load from Google Fonts when online and fall back to system fonts offline.
- Data lives only in the browser; export a backup regularly.
