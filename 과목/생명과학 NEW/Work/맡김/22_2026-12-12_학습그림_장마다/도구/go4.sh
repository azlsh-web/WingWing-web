#!/bin/bash
# 17:04 한도가 풀린 뒤: 멈춘 채팅 6개를 다시 지켜보며 첫 바퀴에 "계속"을 보낸다
S=/c/Users/azlsh/AppData/Local/Temp/claude/16295c3866fd3641/9f34dff7-448c-460a-ab0a-27a96e6b0ecc/scratchpad/gem
cd $S; export GAP=60
python -I watch.py 4e611150-f0a3-4f9b-91d6-0ad338b5ea0d=2c6440119232f36b ee5d75e4-9ef4-4c63-826b-0879c7adc92e=64efc05208aa93ea \
  2f692506-bcb5-4ee4-95aa-67e4a482d999=19deb5dfca21b230 244fc2f8-e4d8-44dc-a558-8cbbca37263b=f73643a9750dbe0b \
  0f3f99c3-bc67-4277-87f3-865fca9d191f=73b527363047e30e 80ed3523-1f75-4d32-bb6f-d1a04024df71=548672e626e16b6e
echo "watch exit $?"
