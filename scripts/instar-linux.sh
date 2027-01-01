#!/bin/sh
# Keep the call last so a pipe must supply the whole program before setup can run.
fail() {
    printf '%s\n' "$1" >&2
    exit 1
}

prepare_error() {
    fail "I couldn’t prepare Node.js. $1 Run the same command again after $2."
}

stop() {
    # A signal can arrive while the shell is waiting for mv to return.
    if [ "$moving" = yes ] && [ ! -d "$stage/node" ] && [ -d "$target" ]; then
        printf 'Stopped before setup started. Node.js is in %s. You can delete that folder.\n' "$target"
    else
        printf '%s\n' 'Stopped. Nothing was installed.'
    fi
    exit 1
}

need() {
    for tool in "$@"; do
        command -v "$tool" >/dev/null 2>&1 && continue
        [ "$tool" != curl ] || fail "Setup needs curl. On Ubuntu, run: sudo apt install curl. Then run the same command again."
        fail "Setup needs $tool. Install it with your Linux package manager and try again."
    done
}

# Probe one directory at a time. Never combine a manager's node with system npm.
probe() (
    PATH=$1:$PATH
    export PATH npm_config_logs_max=0 npm_config_update_notifier=false
    [ -x "$1/node" ] || exit 1
    version=$("$1/node" --version) || exit 1
    printf '%s\n' "$version" | awk -F. '
        /^v[0-9]+[.][0-9]+[.][0-9]+$/ {
            major = substr($1, 2) + 0
            if (major > 22 || (major == 22 && $2 + 0 >= 13)) ok = 1
        }
        END { exit !(NR == 1 && ok) }
    ' || exit 2
    for name in npm npx; do
        [ -x "$1/$name" ] || exit 3
        result=$("$1/$name" --version) && [ -n "$result" ] || exit 3
    done
    printf '%s\n' "${version#v}"
)

discover() {
    # Preserve spaces and literal glob characters in PATH.
    rest=$PATH:
    set --
    while [ -n "$rest" ]; do
        dir=${rest%%:*}
        rest=${rest#*:}
        case "$dir" in
            /*) set -- "$@" "$dir" ;;
            ?*) set -- "$@" "$PWD/$dir" ;;
        esac
    done
    for dir in "$@" "$target/bin" "$HOME"/.instar-node-*/bin "$HOME/.instar/bin" \
        "$HOME/.local/bin" "${NVM_DIR:-$HOME/.nvm}"/versions/node/*/bin \
        "${VOLTA_HOME:-$HOME/.volta}"/tools/image/node/*/bin \
        "${FNM_DIR:-$HOME/.local/share/fnm}"/node-versions/*/installation/bin \
        "$HOME/.fnm"/node-versions/*/installation/bin \
        "${ASDF_DATA_DIR:-$HOME/.asdf}"/installs/nodejs/*/bin \
        "$HOME/.local/share/mise"/installs/node/*/bin; do
        if [ ! -e "$dir/node" ]; then
            if [ -e "$dir/npm" ] || [ -e "$dir/npx" ]; then
                reason='I found npm or npx without Node.js alongside it.'
            fi
            continue
        fi
        if found=$(probe "$dir" </dev/null 2>/dev/null); then
            selected=$dir
            return
        else
            case $? in
                2) reason='I found Node.js but need a stable version of 22.13 or later.' ;;
                3) reason='I found Node.js but need working npm and npx alongside it.' ;;
                *) reason='I found Node.js but could not run it.' ;;
            esac
        fi
    done
}

space() {
    stats=$(LC_ALL=C df -Pk "$1" 2>/dev/null) ||
        fail "I couldn’t check space in $1. Check access to that folder and try again."
    printf '%s\n' "$stats" | LC_ALL=C awk -v required="$2" '
        NR == 2 {
            if ($4 !~ /^[0-9]+$/) exit 2
            if ($4 + 0 >= required) exit 0
            needed = int((required * 10 + 1048575) / 1048576) / 10
            available = int($4 * 10 / 1048576) / 10
            printf "Setup needs %.1f GB free in your home folder. You have %.1f GB. Free some space and run the same command again.\n", needed, available
            exit 1
        }
        END { if (NR < 2) exit 2 }
    '
    case $? in
        0) return ;;
        1) exit 1 ;;
        *) fail "I couldn’t read the free space in $1. Check the output of df and try again." ;;
    esac
}

download() {
    previous_umask=$(umask)
    umask 077
    incomplete='This copy of the installer is incomplete. Download it again.'
    case "$digest" in
        *[!0-9a-f]*|'') fail "$incomplete" ;;
    esac
    [ "${#digest}" = 64 ] || fail "$incomplete"
    stage=$(mktemp -d "$HOME/.instar-stage.XXXXXXXX") ||
        prepare_error 'I couldn’t create a private folder.' 'checking your home folder permissions'
    trap 'rm -rf -- "$stage"' 0
    archive=node-v$release-linux-x64.tar.gz
    curl -q --proto '=https' -fsS --output "$stage/archive" "https://nodejs.org/dist/v$release/$archive" 2>/dev/null ||
        prepare_error 'The download failed.' 'checking your internet connection'
    (cd "$stage" && printf '%s  archive\n' "$digest" | sha256sum -c -) >/dev/null 2>&1 ||
        {
            rm -f -- "$stage/archive" || fail "The Node.js download failed its checksum. Delete $stage/archive before trying again."
            fail "The Node.js download was damaged or changed, so I deleted it. Check your connection and run the same command again. If it happens twice, stop and don't install it another way from the same place."
        }
    mkdir "$stage/node" && tar -xzf "$stage/archive" --strip-components=1 -C "$stage/node" 2>/dev/null ||
        fail "I couldn't unpack Node.js. Check that you have enough free space and run the same command again."
    verified=$(probe "$stage/node/bin" </dev/null 2>/dev/null) && [ "$verified" = "$release" ] ||
        prepare_error 'The downloaded tools failed their version checks.' 'checking that your home allows running programs'
    moving=yes
    mv -nT -- "$stage/node" "$target" && [ ! -d "$stage/node" ] ||
        prepare_error 'I couldn’t put Node.js in its folder.' 'checking for another setup running here'
    umask "$previous_umask"
    rm -rf -- "$stage" || fail "I couldn't clear the temporary folder $stage."
    trap - 0
}

resume_line() {
    # Quote the selected directory as one shell word, including literal apostrophes.
    remaining=$selected
    printf "PATH='"
    while [ "${remaining#*\'}" != "$remaining" ]; do
        printf "%s'%s'" "${remaining%%\'*}" "\\'"
        remaining=${remaining#*\'}
    done
    printf "%s':\"\$PATH\" npx instar@latest install --resume\n" "$remaining"
}

setup() {
    [ -t 0 ] && [ -t 1 ] || fail "$terminal"
    moving=no
    trap 'stop' INT HUP TERM
    need uname awk df
    system=$(uname -s)
    arch=$(uname -m)
    [ "$system" != Darwin ] || fail "On a Mac, use the Mac app: https://instar.sh/#download"
    [ "$system/$arch" = Linux/x86_64 ] ||
        fail "This installer needs Linux on a 64-bit Intel or AMD computer, for example Ubuntu 24.04."
    case "$HOME" in
        *:*) fail 'Use an account whose home folder has no colon in its name.' ;;
        /*) ;;
        *) fail 'Set HOME to your full home folder path and try again.' ;;
    esac
    [ -d "$HOME" ] && [ -w "$HOME" ] && [ -x "$HOME" ] ||
        fail 'Setup needs a writable home folder. Check your home folder permissions and try again.'

    release=24.24.0
    # linux-x64.tar.gz entry in https://nodejs.org/dist/v24.24.0/SHASUMS256.txt
    digest=dde10a3a9dc4b3a942ecd0aef322dd9ed3ad869eebe7988cfba8101efd6ea937
    target=$HOME/.instar-node-v$release
    selected=
    reason=
    discover
    # 1.5 GiB for install, plus 512 MiB for the archive and extracted tree.
    required=1572864
    if [ -z "$selected" ]; then
        need getconf curl sha256sum tar gzip mkdir mktemp mv rm
        libc=$(getconf GNU_LIBC_VERSION 2>/dev/null)
        printf '%s\n' "$libc" | awk -F '[ .]' '$1=="glibc" && ($2+0>2 || ($2==2 && $3+0>=28)) { ok=1 } END { exit !ok }' ||
            fail 'The Node.js download needs glibc 2.28 or later. Use Ubuntu 24.04 on x64.'
        required=$((required + 524288))
        original=$target
        suffix=0
        while [ -e "$target" ] || [ -L "$target" ]; do
            suffix=$((suffix + 1))
            target=$original-$suffix
        done
    fi
    space "$HOME" "$required"
    for folder in "$HOME/.instar" "$HOME/.instar/agents"; do
        if [ -d "$folder" ]; then
            [ -w "$folder" ] && [ -x "$folder" ] || fail "Check write access to $folder and try again."
            space "$folder" 1572864
        elif [ -e "$folder" ] || [ -L "$folder" ]; then
            fail "Setup needs a folder at $folder. Check that path and try again."
        fi
    done
    printf '%s\n' 'This sets up a new Instar agent on this computer. To bring an existing agent here, ask that agent.'
    if [ -n "$selected" ]; then
        printf 'I found Node.js %s. I’ll use it.\n' "$found"
    else
        if [ -n "$reason" ]; then
            printf '%s I’ll leave your existing copy unchanged.\n' "$reason"
        fi
        printf 'I’ll download Node.js %s (about 59 MB) with npm and npx into %s for this account.\n' "$release" "$target"
    fi
    printf '%s\n' "I'll start Instar setup. It asks a few questions, including which AI you want to use."
    printf '%s' 'Type y and press Enter to continue, or press Enter to stop: '
    if [ "$accept" = yes ]; then
        printf '%s\n' 'yes'
    else
        IFS= read -r answer || stop
        case "$answer" in y|Y|[Yy][Ee][Ss]) ;; *) stop ;; esac
    fi
    if [ -z "$selected" ]; then
        download || exit 1
        selected=$target/bin
        found=$release
    fi
    checked=$(probe "$selected" </dev/null 2>/dev/null) && [ "$checked" = "$found" ] ||
        prepare_error 'Node.js, npm or npx changed during setup.' 'checking those three programs'
    PATH=$selected:$PATH
    export PATH
    printf '%s\n' 'If setup is interrupted, copy this line into a new terminal to continue. Starting another agent is a separate step.'
    resume_line
    case "$selected" in
        "$HOME"/.instar-node-*) printf '%s\n' 'If a new terminal can’t find npx, use the line above to continue setup.' ;;
    esac
    trap - INT HUP TERM
    exec npx instar@latest install
}

main() {
    accept=no
    usage='Usage: sh instar-linux.sh [--help | --yes]'
    [ "$#" -le 1 ] || fail "$usage"
    if [ "$#" = 1 ]; then
        case "$1" in
            --help) printf '%s\n' "$usage" 'Use --yes to accept only the printed plan. Setup still needs a terminal.'; exit 0 ;;
            --yes) accept=yes ;;
            *) fail "$usage" ;;
        esac
    fi
    terminal='Open a terminal on the computer where you want your agent to run and start setup there.'
    ( : <>/dev/tty ) 2>/dev/null || fail "$terminal"
    setup </dev/tty >/dev/tty 2>&1
}

main "$@"
