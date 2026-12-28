#!/usr/bin/env bash
# Runs every browser probe the right way and fails on an empty log (11 probes are modules driven by inbox.browser.cjs).
# Usage: scripts/run-probes.sh <built copy> [<copy built with the Apple env below>]   (Apple sign-in is off for now: leave the second copy out)
#   NODE_PATH must point at a node_modules folder with playwright. JOBS (default 4) probes run at a time.
# Logs: <copy>/probe-logs/<name>.log
# Never build a copy while its probes still run: see scripts/_build-check.cjs (the run stops, or ends as INVALID RUN).
set -u
main=${1:?built copy}
export apple=${2:-}
export JOBS=${JOBS:-4}

list() {
  for width in 390 820 1366; do for group in guest login state pages business forms home; do echo "$main panel-guards-$group panel-guards $width $group"; done; done
  # The layout group runs only when named: the page box against the rail at the narrow desktop widths too.
  for width in 390 1024 1280 1366 1920; do echo "$main panel-guards-layout panel-guards $width layout"; done
  for width in 390 1366; do echo "$main auth-host auth-host $width"; echo "$main wash-entry wash-entry $width"; echo "$main industrial-search industrial-search $width"; done
  for width in 390 820 1366; do echo "$main card-payment card-payment $width"; done
  for width in 390 820 1366; do echo "$main booking-steps booking-steps $width"; done
  for width in 390 820 1366; do echo "$main ratings-questions ratings-questions $width"; done
  for width in 390 820 1366; do echo "$main vehicles-wallet vehicles-wallet $width"; done
  echo "$main glass-hover glass-hover"
  echo "$main past-appointments past-appointments"
  echo "$main appointments-list appointments-list"
  echo "$main delay-notice delay-notice"
  echo "$main result-window result-window"
  for name in intro-flags service-entry damage-report hero-flags service-discounts rebook-transfer past-offers booking-category apple-login request-new-date; do
    echo "$main $name $name"
  done
  echo "$main inbox inbox"
  for option in selection discovery stories providers favorites panel search general-campaigns discounts compare-cars waitlist-concurrency profile-reloads rollover assistant; do
    echo "$main inbox--$option inbox --$option"
  done
  # One entry per (group, width), so the slow login probes share the JOBS slots. Apple scenarios need the Apple build.
  for dir in $main $apple; do
    providers="google facebook"; [ "$dir" = "$apple" ] && providers="$providers apple"
    for width in 390 1366; do
      for group in social signup stale edits reopen; do echo "$dir auth-lifecycle-$group-$width auth-lifecycle --child $group $width"; done
      for provider in $providers; do echo "$dir social-registration-$provider-$width social-registration --child $provider $width"; done
    done
  done
}

one() {
  dir=$1 name=$2 file=$3; shift 3
  if [ "$dir" = "$apple" ]; then
    export NEXT_PUBLIC_APPLE_CLIENT_ID=org.example.web NEXT_PUBLIC_APPLE_REDIRECT_URI=https://example.org/auth/apple
  fi
  case ${1:-} in --*|'') ;; *) export PROBE_WIDTH=$1; name=$name-$1; shift ;; esac
  cd "$dir" && mkdir -p probe-logs || exit 1
  start=$SECONDS
  node "scripts/$file.browser.cjs" "$@" > "probe-logs/$name.log" 2>&1
  code=$?
  if [ $code -eq 0 ] && [ ! -s "probe-logs/$name.log" ]; then code=EMPTY; fi
  if [ "$code" = 0 ]; then echo "ok   $name $((SECONDS - start))s"; else echo "FAIL $name ($code) $((SECONDS - start))s"; exit 1; fi
}
export -f one

# The build must be whole before the first probe ...
before=$(node "$main/scripts/_build-check.cjs" "$main") || exit 1

list | xargs -P "$JOBS" -L 1 bash -c 'one "$@"' _
code=$?
# ... and still the same build, still whole, after the last one.
after=$(node "$main/scripts/_build-check.cjs" "$main")
if [ "$after" != "$before" ]; then echo "INVALID RUN: the build changed or broke while the probes ran ($before -> ${after:-not usable})"; code=1; fi
[ $code -eq 0 ] && echo "ALL PROBES PASSED" || echo "SOME PROBES FAILED"
exit $code
