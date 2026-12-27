#!/bin/bash
# Lance l'essai. Si l'émulateur lui-même a disparu, crée /tmp/emulateur-perdu pour autoriser une nouvelle tentative.
# Un échec de l'application, émulateur encore vivant, reste un échec.
rm -f /tmp/emulateur-perdu
adb install -r ../app/build/outputs/apk/debug/app-debug.apk || exit 1
adb logcat -v time > /tmp/logcat.txt & 
python3 essai.py; code=$?
if [ $code -ne 0 ]; then
  if grep -A12 'FATAL EXCEPTION' /tmp/logcat.txt; then echo "Plantage de l'application"
  elif [ "$(timeout 20 adb get-state 2>/dev/null)" != device ] || ! timeout 20 adb shell true; then echo "Émulateur perdu, aucun plantage de l'application dans le journal"; touch /tmp/emulateur-perdu; fi
fi
exit $code
