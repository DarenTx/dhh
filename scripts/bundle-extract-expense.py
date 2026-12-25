#!/usr/bin/env python3
"""Bundle extract-expense into one file for the single-file deploy helper.

index.ts imports helpers from ../_shared/extract-common.ts. The Supabase
deploy helper uploads a single index.ts, so strip the import and the
`export` keywords and concatenate shared-first. Fails loudly on duplicate
top-level declarations, which would otherwise boot-error.
"""
import collections
import pathlib
import re
import sys

root = pathlib.Path(__file__).resolve().parent.parent / "supabase/functions"
shared = re.sub(r"^export ", "", (root / "_shared/extract-common.ts").read_text(), flags=re.M)
index = re.sub(
    r"import \{[^}]*\} from '\.\./_shared/extract-common\.ts';\n",
    "",
    (root / "extract-expense/index.ts").read_text(),
)
bundle = shared + "\n" + index

names = re.findall(
    r"^(?:async function|function|const|let|interface|type|class) ([A-Za-z_$][\w$]*)",
    bundle,
    flags=re.M,
)
dupes = [name for name, count in collections.Counter(names).items() if count > 1]
if dupes:
    sys.exit(f"duplicate top-level declarations in bundle: {dupes}")

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/extract-expense.ts")
out.write_text(bundle)
print(f"bundled {len(bundle)} bytes -> {out}")
