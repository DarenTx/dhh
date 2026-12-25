#!/usr/bin/env python3
"""Bundle inbound-email into one file for the single-file deploy helper.

capture-logic.ts and statement-announcement.ts are the pure,
unit-tested modules; index.ts imports them. The Supabase deploy helper
uploads a single index.ts, so strip the imports and the `export`
keywords and concatenate logic-first. Fails loudly on duplicate
top-level declarations, which would otherwise boot-error.
"""
import collections
import pathlib
import re
import sys

base = pathlib.Path(__file__).resolve().parent.parent / "supabase/functions/inbound-email"
parts = []
for name in ("capture-logic.ts", "statement-announcement.ts"):
    parts.append(re.sub(r"^export ", "", (base / name).read_text(), flags=re.M))
index = re.sub(
    r"import \{[^}]*\} from '\./(?:capture-logic|statement-announcement)\.ts';\n",
    "",
    (base / "index.ts").read_text(),
)
bundle = "\n".join(parts) + "\n" + index

names = re.findall(
    r"^(?:async function|function|const|let|interface|type|class) ([A-Za-z_$][\w$]*)",
    bundle,
    flags=re.M,
)
dupes = [name for name, count in collections.Counter(names).items() if count > 1]
if dupes:
    sys.exit(f"duplicate top-level declarations in bundle: {dupes}")

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/inbound-email.ts")
out.write_text(bundle)
print(f"bundled {len(bundle)} bytes -> {out}")
