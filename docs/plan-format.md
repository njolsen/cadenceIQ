# The CadenceIQ plan file

CadenceIQ reads a training plan written as one table, with plain code and no AI. Any AI chat can make that table from a plan in another shape, such as a coach's PDF, a book's table or your own notes. The app's guide (Calendar → "How to make a plan file") has a prompt to copy for that.

The format is defined in code in `src/lib/planFormat.js`. The guide, the template (`public/cadenceiq-plan-template.csv`) and this page follow it, and `planFormat.test.js` checks that the template and the examples match.

## How the upload reads it

The file is read in the browser and is never sent to the server. Rows above the header (a title, for example) are skipped. The upload also accepts a few common variations:

- column names such as `name` / `workout` for title, or `planned tss`;
- durations written `90`, `90 min`, `1h30m` or `1.5 h`, and spreadsheet time cells;
- dates written `M/D/YYYY`, and spreadsheet date cells;
- `min` / `sec`, `@`, `FTP` and `zone 2` in the structure, and `,` between steps.

A ride with no structure is given one steady step at a zone guessed from its title, shown in amber for you to check or edit. A gym session with no time is given 1 hour, a mobility session 20 minutes. A session with no week and day (or date) is left out until you edit it.

## Accepted files

You can upload any of these, as long as the table has the columns below with a header row:

- a spreadsheet (`.xlsx`, or a `.csv` export);
- a Word document with the table (`.docx`);
- a PDF with the table.

## Columns

| column | what goes in it |
|---|---|
| `type` | `session` (or blank), `phase`, `week` or `plan` |
| `week` | The plan week; 1 is the first week. A phase gives a range, such as `1-4`. |
| `day` | `Mon` `Tue` `Wed` `Thu` `Fri` `Sat` `Sun` |
| `date` | Use instead of week + day: the date as `YYYY-MM-DD`. |
| `title` | The session's name, or the phase or plan name. |
| `sport` | `bike` (or blank), `gym` (strength) or `mobility` (stretching, mobility, yoga or physical therapy) |
| `duration` | The total time as `h:mm`, such as `1:30`. |
| `structure` | The ride's steps, separated by `;` (see below). Leave it blank for gym and mobility sessions or a free ride. |
| `key` | `yes` for the week's key sessions; blank otherwise. |
| `tss` | Optional. A session's planned TSS, or a `week` row's target. |
| `notes` | Anything else, such as cues, cadence or fuelling. On a `phase` row, the phase's focus. On a `mobility` row, its exercises as `name: amount`, separated by `;` (each becomes a line on the session). |

Weeks run Monday to Sunday, and week 1 is the week the plan starts in. Rest days get no row.

Each type of row fills these columns:

| `type` | columns it uses |
|---|---|
| `plan` | `title`: the plan's name. If there is no `plan` row, the file name is used. |
| `phase` | `week` (a range), `title` and `notes` (its focus) |
| `week` | `week`, `tss` (the target) and `notes` |
| `session` / blank | every session column |

## Structure

| | |
|---|---|
| A step | A time and a target: `10m Z2`, `20m 88-94%`, `30s 150%`. |
| Time | `h`, `m` or `s`: `1h`, `45m`, `1h30m`, `30s`. |
| Target | A zone (`Z1`–`Z7`, or a range such as `Z2-Z3`), or % of FTP (`95%` or `88-94%`). A range means "ride inside it". |
| Repeats | Sets x (steps): `4x(8m 100%; 4m Z1)`. |
| Labels | Optional words before the time: `warm-up 15m Z1-Z2`, `cool-down 10m Z1`. |
| Ramps | `ramp` followed by a range: `ramp 10m 50-75%` rises from the first number to the second. |

These are the zones as % of FTP (Coggan). The last column is the % used for a zone target. A % range is ridden at its midpoint.

| zone | name | range | ridden at |
|---|---|---|---|
| Z1 | Active recovery | under 55% | 50% |
| Z2 | Endurance | 56–75% | 65% |
| Z3 | Tempo | 76–90% | 83% |
| Z4 | Threshold | 91–105% | 98% |
| Z5 | VO2 max | 106–120% | 113% |
| Z6 | Anaerobic | 121–150% | 130% |
| Z7 | Sprint | over 150% | 160% |

## Example

```csv
type,week,day,date,title,sport,duration,structure,key,tss,notes
plan,,,,Spring base,,,,,,
phase,1-3,,,Base,,,,,,Aerobic volume
phase,4,,,Recovery,,,,,,Absorb the work
week,1,,,,,,,,380,
,1,Tue,,Sweet spot 3x10,,1:15,warm-up 15m Z1-Z2; 3x(10m 88-94%; 5m Z1); cool-down 15m Z1,yes,,
,1,Thu,,Endurance,,1:30,90m Z2,,,
,1,Fri,,Strength,gym,0:45,,,,"Squats, deadlifts, core"
,1,Fri,,Hip mobility,mobility,0:20,,,,Hip flexor stretch: 2 x 45 s each side; Pigeon pose: 2 x 60 s each side; Foam roll quads
,1,Sat,,Long ride,,3:00,3h Z2,yes,,Fuel 60 g carbs an hour
```

## Example files

`docs/plan-examples/` holds example files that the upload's tests read (`calendar/upload/planFiles.test.js`, CIQ-87):

- `spring-base.csv`, `.xlsx`, `.docx` and `.pdf`: the same 4-week plan in each accepted format, with phases, weekly targets, gym days and key sessions.
- `coach-dates.csv`: sessions given by date instead of week and day, with planned TSS, a free ride with no structure, and quoted text containing commas.
