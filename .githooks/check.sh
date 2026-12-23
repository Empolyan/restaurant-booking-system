#!/bin/sh
# Shared privacy checks. Usage: check.sh staged | history | message <file>
set -eu

fail() { echo "BLOCKED: $1" >&2; exit 1; }

# Optional private word list, kept inside .git so it is never published. A second file
# may hold sed commands that remove ordinary words which happen to contain a private one.
words="$(git rev-parse --git-common-dir)/info/private-words"
ordinary="$words-ordinary.sed"

find_gitleaks() {
  if command -v gitleaks >/dev/null 2>&1; then echo gitleaks; return; fi
  for candidate in "${LOCALAPPDATA:-}"/Microsoft/WinGet/Packages/Gitleaks.Gitleaks_*/gitleaks.exe; do
    if [ -x "$candidate" ]; then echo "$candidate"; return; fi
  done
  fail "gitleaks is not installed. See the README."
}

check_paths() {
  if grep -Ei '(^|/)(PROMPT\.md|CLAUDE\.local\.md|settings\.local\.json|\.env(\..+)?)$' | grep -v '\.env\.example$'; then
    fail "private file in the commit"
  fi
}

without_ordinary() {
  if [ -s "$ordinary" ]; then LC_ALL=C sed -f "$ordinary"; else cat; fi
}

check_words() {
  [ -s "$words" ] || return 0
  # A broken command would leave nothing to check, which looks like nothing found.
  if [ -s "$ordinary" ] && ! sed -f "$ordinary" </dev/null; then fail "$ordinary does not work"; fi
  if without_ordinary | grep -aqiFf "$words"; then fail "private word found in $1"; fi
}

check_identity() {
  if grep -vE '^([^@]+@users\.noreply\.github\.com|noreply@github\.com)$'; then
    fail "use your GitHub noreply address as the commit email"
  fi
}

[ -s "$words" ] || echo "Note: no private word list at $words" >&2

case "$1" in
  staged)
    git -c core.quotePath=false diff --cached --name-only | check_paths
    git -c core.quotePath=false diff --cached --name-only | check_words "a file name"
    git diff --cached --text --unified=0 | grep -a '^+' | check_words "the staged changes"
    { git var GIT_AUTHOR_IDENT; git var GIT_COMMITTER_IDENT; } \
      | sed 's/.*<\(.*\)>.*/\1/' | check_identity
    "$(find_gitleaks)" git --staged --redact --no-banner
    ;;
  message)
    check_words "the commit message" < "$2"
    "$(find_gitleaks)" stdin --redact --no-banner < "$2"
    ;;
  history)
    git -c core.quotePath=false log --all -m --format= --name-only | sort -u | check_paths
    git log --all --not --remotes --format='%ae%n%ce' | check_identity
    git log --all --not --remotes -m -p --text --format='%an %ae %cn %ce %B' \
      | check_words "unpushed commits"
    git log --all --format=%B | "$(find_gitleaks)" stdin --redact --no-banner
    "$(find_gitleaks)" git --redact --no-banner --log-opts="--all -m"
    ;;
esac
