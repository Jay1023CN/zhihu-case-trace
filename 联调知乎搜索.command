#!/bin/zsh
set -e
cd -- "${0:A:h}"
if [[ -z ${ZHIHU_ACCESS_SECRET:-} ]]; then
  print '请在 https://developer.zhihu.com/profile 获取 Access Secret。不要发到聊天，也不要写进 GitHub。'
  read -rs 'ZHIHU_ACCESS_SECRET?粘贴知乎 Access Secret，然后回车（不会显示）：'
  print
  export ZHIHU_ACCESS_SECRET
fi
if [[ -z ${ZHIHU_ACCESS_SECRET:-} ]]; then
  print -u2 '没有输入 Access Secret，已退出。'
  exit 1
fi
print '正在检查官方当日限免额度，本步不消耗业务额度。'
quota=$(python3 zhihu_search.py --quota)
print -r -- "$quota"
if ! print -r -- "$quota" | python3 -c 'import json,sys; n=json.load(sys.stdin)["zhihu_search"]; sys.exit(not (type(n) is int and n > 0))'; then
  print -u2 '知乎搜索没有返回可用的限免次数，未启动联网版。'
  exit 1
fi
print '看到启动地址后，在浏览器打开 http://127.0.0.1:8768；只有点击搜索才会发送请求。'
exec python3 run.py --port 8768
