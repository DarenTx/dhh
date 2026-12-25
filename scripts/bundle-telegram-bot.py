#!/usr/bin/env python3
"""Bundle telegram-bot into one file for the single-file deploy helper.

tenant-match.ts, catchup.ts, facts.ts and staging.ts are pure, unit-tested modules;
index.ts imports them. Strip the imports and `export` keywords and
concatenate logic-first. Fails loudly on duplicate top-level declarations.
"""
import collections
import pathlib
import re
import sys

base = pathlib.Path(__file__).resolve().parent.parent / "supabase/functions/telegram-bot"
parts = []
for name in ("tenant-match.ts", "catchup.ts", "facts.ts", "staging.ts"):
    parts.append(re.sub(r"^export ", "", (base / name).read_text(), flags=re.M))
index = re.sub(
    r"import \{[^}]*\} from '\./(?:tenant-match|catchup|facts|staging)\.ts';\n",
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

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/telegram-bot.ts")
out.write_text(bundle)
print(f"bundled {len(bundle)} bytes -> {out}")
