#!/usr/bin/env python3
"""Bundle complete-document-upload into one file for the single-file deploy helper.

upload-logic.ts is the pure, unit-tested module; index.ts imports it.
The Supabase deploy helper uploads a single index.ts, so strip the import
and the `export` keywords and concatenate logic-first. Fails loudly on
duplicate top-level declarations, which would otherwise boot-error.
"""
import collections
import pathlib
import re
import sys

base = (
    pathlib.Path(__file__).resolve().parent.parent
    / "supabase/functions/complete-document-upload"
)
logic = re.sub(r"^export ", "", (base / "upload-logic.ts").read_text(), flags=re.M)
index = re.sub(
    r"import \{[^}]*\} from '\./upload-logic\.ts';\n",
    "",
    (base / "index.ts").read_text(),
)
bundle = logic + "\n" + index

names = re.findall(
    r"^(?:async function|function|const|let|interface|type|class) ([A-Za-z_$][\w$]*)",
    bundle,
    flags=re.M,
)
dupes = [name for name, count in collections.Counter(names).items() if count > 1]
if dupes:
    sys.exit(f"duplicate top-level declarations in bundle: {dupes}")

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/complete-document-upload.ts")
out.write_text(bundle)
print(f"bundled {len(bundle)} bytes -> {out}")
