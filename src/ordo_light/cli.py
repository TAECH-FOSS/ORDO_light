"""Command-line interface: ``ordo-light <tool> <command> …``.

Every tool brings its own commands and registers them here.
"""

import argparse
import sys
from collections.abc import Sequence

import ordo_light
from ordo_light.organiser import cli as organiser


def _parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="ordo-light", description=ordo_light.__doc__)
    parser.add_argument("--version", action="version", version=f"%(prog)s {ordo_light.__version__}")
    tools = parser.add_subparsers(required=True, metavar="TOOL")
    organiser.register(tools)
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    args = _parser().parse_args(argv)
    try:
        args.run(args)
    except (OSError, ValueError) as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    return 0
