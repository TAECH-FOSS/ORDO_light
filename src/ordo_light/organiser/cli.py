"""Commands of the Organiser: ``build`` and ``new``.

Implements: ORG-001, ORG-002, ORG-003
"""

import argparse
from pathlib import Path

from ordo_light import organiser
from ordo_light.organiser.builder import DEFAULT_LOGO, languages, write_program
from ordo_light.organiser.data import DATA_FOLDER, empty_plan, write_first_version

DEFAULT_OUTPUT = Path("output")


def _build(args: argparse.Namespace) -> None:
    path = write_program(args.output, args.language, args.organisation, args.logo)
    print(f"Written: {path}")


def _new(args: argparse.Namespace) -> None:
    path = write_first_version(args.output / DATA_FOLDER, empty_plan(args.language))
    print(f"Written: {path}")


def register(tools: "argparse._SubParsersAction[argparse.ArgumentParser]") -> None:
    """Adds the Organiser to the tools of ``ordo-light``."""
    parser = tools.add_parser("organiser", help=organiser.__doc__, description=organiser.__doc__)
    commands = parser.add_subparsers(required=True, metavar="COMMAND")

    common = argparse.ArgumentParser(add_help=False)
    common.add_argument(
        "--output",
        type=Path,
        default=DEFAULT_OUTPUT,
        help="output folder (default: %(default)s)",
    )
    common.add_argument(
        "--language",
        choices=languages(),
        default="en",
        help="language of the user interface (default: %(default)s)",
    )

    build = commands.add_parser("build", parents=[common], help="generate the HTML file")
    build.add_argument(
        "--organisation",
        default="ORDO light",
        metavar="NAME",
        help="name shown in front of “Organiser” (default: %(default)s)",
    )
    build.add_argument(
        "--logo",
        type=Path,
        default=DEFAULT_LOGO,
        metavar="FILE",
        help="logo as PNG, SVG or JPEG, about 160 pixels high (default: a neutral icon)",
    )
    build.set_defaults(run=_build)

    new = commands.add_parser(
        "new", parents=[common], help=f"create an empty plan in the {DATA_FOLDER} folder (once)"
    )
    new.set_defaults(run=_new)
