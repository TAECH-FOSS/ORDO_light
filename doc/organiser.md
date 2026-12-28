# Organiser

Shared task and annual planning as a single HTML file that everyone opens locally in their browser.
The group only needs a shared cloud folder, whatever the provider.

## Setting it up for a group

1. Set up the project as described in the [README](../README.md).
2. Generate the program and an empty plan:

   ```bash
   ordo-light organiser build --organisation "My Club" --logo logo.png
   ordo-light organiser new
   ```

3. Put the content of `output/` into the shared cloud: the HTML file and the folder `DATABASE`.
4. Open the HTML file, choose the folder `DATABASE`, choose your name and replace the example entries
   under "People" and "Projects" with your own. Save and upload the new file.

| Argument | Meaning | Default |
|---|---|---|
| `--organisation NAME` | name in front of "Organiser" (`build` only) | ORDO light |
| `--logo FILE` | PNG, SVG or JPEG, about 160 pixels high (`build` only) | neutral icon |
| `--language en\|de` | language of the user interface | `en` |
| `--output DIR` | output folder | `output` |

## Using it

1. **Fetch:** download the whole folder `DATABASE` and open it in the Organiser. A ZIP file can be
   dragged into the window without unpacking it.
2. **Edit.** Changes have to be confirmed with "Apply", so that nothing is changed by accident.
3. **Save:** the browser puts a new file into its downloads folder.
4. **Upload** that file to `DATABASE` in the cloud. Leave the older files there.

The HTML file only has to be downloaded again when there is a new program version.

## How it works

- **Always the whole folder:** if two people work at the same time, there are two files with the same
  ancestor. The program compares both with this ancestor, field by field, and applies both sets of
  changes. It needs all three files for that, so it does not accept single files.
- **Both changed the same field:** the previous value stays, and both new values are kept as a conflict.
  The people responsible for the project decide on their dashboard, or everyone if there are none. Decided
  conflicts stay in the data, so that nobody is asked twice.
- **One file per version:** `Organiser-Data_<date>_<time>.json`. Nothing is ever overwritten. Every
  version contains the IDs of all its ancestors.
- **Where files are saved:** a web page cannot decide that. The browser's downloads folder is used.
- **Tidying up:** the page "Changes" says at the bottom which old files may be deleted. Never delete by
  age alone: after a long break even the latest file is old.

### Data format

Format 7. One JSON object with `format`, `version` (`id`, `time`, `by`, `ancestors`), `lastNumber` and
seven lists. Every entry has an `id`, which the program uses internally. Projects, work packages,
milestones and tasks also have a `number` that is shown as `ID0001`. All of them share one sequence,
and `lastNumber` is the highest number ever given, so a number is not used again after deleting.

| List | Fields |
|---|---|
| `people` | `firstName`, `lastName`, `initials`, `role`, `email`; `everyone: true` marks the entry that stands for the whole group |
| `projects` | `name`, `owners`, `keyDate`, `keyDateMeaning`, `remark`; `closed` (a date) once the project is completed |
| `packages` | `project`, `name` |
| `milestones` | `project`, `name`, `date` |
| `tasks` | `kind` (`recurring`, `one_off`), `project`, `package`, `title`, `assignees`, `status` (`open`, `in_progress`, `done`, `cancelled`), `description`, `notes` |
| – recurring | `startWeeks`, `durationWeeks`, `ownKeyDate`, `dateSource` |
| – one-off | `start`, `end` |
| `meetings` | `date`, `time`, `place`, `topic`, `agenda` |
| `conflicts` | `list`, `entry` (its `id`), `field`, `before`, `values` (each `value`, `by`, `time`); `decided` (`by`, `time`) once somebody has chosen |

Format 4 had no `milestones`, format 5 no numbers, format 6 no `conflicts`. Such files are still read and
are saved in format 7.
Entries without a number get one when the file is opened (`Core.complete`): the oldest first, so that
everybody gets the same numbers from the same file. If two people working in parallel give the same
number, the older entry keeps it when merging, and the program says which entry has a new one.

`description`, `remark`, `agenda` and the `text` of notes are plain text. `**bold**` and
`~~struck through~~` mark formatted text, `• ` and `1. ` at the start of a line a list item.
`[[tasks:ID]]` refers to another entry by its `id`; `projects`, `packages`, `milestones` and `people` work
the same way.

Recurring tasks start on the Monday of the week of the key date, moved by `startWeeks`.

To change the format, increase `FORMAT` in `template/core.js` and in `data.py`, and make `Core.check`
accept older data. Older programs then ask the user to download the new HTML file.

## Moving from the Organisator 3.x

The predecessor used a different data format. Before switching, everyone has to save and upload their
changes with the old program. Then convert the complete old data folder once:

```bash
python scripts/convert_legacy_data.py OLD_FOLDER output/DATABASE
```

History and versions are kept. The former fields "Kanal", "Braucht" and "Liefert" no longer exist;
their content is appended to the description of the task. From then on, only the new program may be used.
