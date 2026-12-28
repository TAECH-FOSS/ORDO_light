# ORDO_light

A collection of small, standalone helpers for everyday organisation in clubs and small teams. ORDO light is also the proving ground for [ORDO](https://github.com/TAECH-FOSS/ordo): ideas are tried out here first.

> [!NOTE]
> ORDO light is in early development. Helpers and interfaces may change.

## Helpers

| Helper | What it does |
|---|---|
| [Organiser](doc/organiser.md) | Shared task and annual planning in a single HTML file: tasks, schedule, meetings. Needs no server, only a shared cloud folder. |

## ORDO or ORDO light?

- **ORDO light** is a set of separate, lightweight programs. Each helper does one job and can be used on its own. There is no central platform to host.
- **ORDO** is the all-in-one software that brings member lists, sign-ups and forms together in one place.

Helpers that prove useful in ORDO light may later become part of ORDO.

## Getting started

You need Python 3.12 or newer. The setup script creates a virtual environment in `.venv`:

```bash
scripts/setup-dev.sh
source .venv/bin/activate
```

All helpers are commands of one program, `ordo-light`. For example, this generates the Organiser
for your club:

```bash
ordo-light organiser build --organisation "My Club" --logo logo.png
```

See `ordo-light --help` for everything else and [doc/development.md](doc/development.md) for
working on the project.

## Contributing

Contributions are welcome. Please open an issue to discuss larger changes before submitting a pull request.

The repository language is British English. Personal data of real people must never be committed.

## Licence

Copyright © 2026 TÄCH

ORDO light is licensed under the [European Union Public Licence v. 1.2 (EUPL-1.2)](LICENSE).
The licence is available in all official EU languages, including
[German](https://joinup.ec.europa.eu/collection/eupl/eupl-text-eupl-12).

---

<sub>`T/:\CH[ordo-light]` · an open-source project by [TÄCH](https://github.com/TAECH-FOSS)</sub>
