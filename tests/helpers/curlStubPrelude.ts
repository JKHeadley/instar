/**
 * Test-only prelude for curl stubs that stand in for curl under
 * telegram-reply.sh.
 *
 * The script no longer puts headers or the body on curl's command line: it
 * calls `curl -q --header @- --data-binary @<fd> ...`, with the headers on
 * stdin and the body on a separate descriptor. Older stubs read
 * `-H <header>` and `-d <body>` from their arguments. This prelude expands
 * the new form back into that argument form and re-runs the stub, so those
 * stubs keep checking what they always checked.
 *
 * Use it as the FIRST text of the stub file, in place of the shebang line.
 * It does not prove that argv is clean; telegram-reply-no-secret-argv.test.ts
 * proves that against the real argv.
 */
export const CURL_STUB_PRELUDE = `#!/bin/bash
if [ -z "\${CURL_STUB_EXPANDED:-}" ]; then
  _stub_args=()
  while [ "$#" -gt 0 ]; do
    case "$1" in
      -q) shift; continue ;;
      --header)
        if [ "\${2:-}" = "@-" ]; then
          while IFS= read -r _stub_line || [ -n "$_stub_line" ]; do
            [ -n "$_stub_line" ] && _stub_args+=(-H "$_stub_line")
          done
          shift 2; continue
        fi ;;
      --data-binary)
        case "\${2:-}" in
          @-) _stub_args+=(-d "$(cat)"); shift 2; continue ;;
          @*) _stub_args+=(-d "$(cat "\${2#@}")"); shift 2; continue ;;
        esac ;;
    esac
    _stub_args+=("$1"); shift
  done
  CURL_STUB_EXPANDED=1 exec "$0" "\${_stub_args[@]}" </dev/null
fi
`;
