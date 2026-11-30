#!/usr/bin/env bash
# Chạy toàn bộ kịch bản demo (docs/demo-script.md) bằng một lệnh, để quay video.
#
#   sudo lab/demo_auto.sh               mỗi bước dừng chờ Enter (khuyến nghị: nói xong mới bấm)
#   sudo lab/demo_auto.sh --auto [giây]  tự chạy, nghỉ [giây] giữa các bước (mặc định 15)
#   sudo lab/demo_auto.sh --prep         chỉ chuẩn bị (make up, gỡ bộ lọc), chạy TRƯỚC khi bấm quay
#
# Mỗi lệnh được in ra (dạng "$ lệnh") trước khi chạy để người xem thấy đang gõ gì.
# Cuối cùng in tổng thời gian: đó là số liệu cho SC-009.
# Chạy với root trong WSL/Linux. KHỐI B11 (demo) — docs/ARCHITECTURE.md §4.
set -uo pipefail
cd "$(dirname "$0")/.."

MODE=enter DELAY=15 WATCH=8
case "${1:-}" in
  --auto) MODE=auto; DELAY=${2:-15} ;;
  --prep) MODE=prep ;;
  "") ;;
  *) sed -n '2,10p' "$0"; exit 2 ;;
esac

FWC=xdplab-fw-node-1
CL=xdplab-client-1
B=$'\e[1m' R=$'\e[31m' G=$'\e[32m' Y=$'\e[33m' C=$'\e[36m' N=$'\e[0m'

run() {  # in lệnh rồi chạy
  printf '%s$ %s%s\n' "$G" "$*" "$N"
  eval "$@"
}
fw() { docker exec "$FWC" xdpfw "$@"; }
step() {  # step <số> <tiêu đề> <gợi ý lời nói>
  printf '\n%s━━━ Bước %s — %s ━━━%s\n' "$B$R" "$1" "$2" "$N"
  [ -n "${3:-}" ] && printf '%s💬 %s%s\n' "$C" "$3" "$N"
}
pause() {
  if [ "$MODE" = auto ]; then
    printf '%s(tiếp sau %ss)%s\n' "$Y" "$DELAY" "$N"; sleep "$DELAY"
  else
    read -rp "${Y}[Enter] để tiếp…${N}" _ </dev/tty
  fi
}

prep() {
  run make up
  run lab/demo.sh clear
  printf '\n%sĐã sẵn sàng.%s Mở http://localhost:3000 (dashboard XDP Firewall, "Last 5 minutes"),\n' "$B" "$N"
  printf 'mở file slide ở slide kết quả Đo 1, rồi bấm quay và chạy: sudo lab/demo_auto.sh\n'
}

if [ "$MODE" = prep ]; then prep; exit 0; fi

# Kiểm tra lab đang chạy; nếu chưa thì chuẩn bị luôn (phần này không nên lọt vào video).
if ! docker exec "$FWC" true 2>/dev/null; then
  echo "Lab chưa chạy — đang chuẩn bị (nên chạy --prep trước khi quay)."; prep
fi
IF=$(docker exec "$FWC" cat /run/xdp_iface)
lab/demo.sh clear >/dev/null 2>&1
T0=$(date +%s)

step 0 "Topology" "6 container: client 10.10.1.10 và attacker 10.10.1.66 ở net_ext, server 10.10.2.20 ở net_int, fw-node định tuyến ở giữa, XDP gắn ở interface phía ngoài ($IF)."
run make ps
pause

step 1 "Traffic hợp lệ" "Client tải trang web và ping server, đi qua fw-node."
run docker exec $CL curl -s http://10.10.2.20/
run docker exec $CL ping -c 3 -q 10.10.2.20
pause

step 2 "Tấn công flood" "Attacker bắn UDP 64 byte, 200 nghìn gói/s. Chưa có bộ lọc: drop = 0, CPU khoảng 85–100/800."
run lab/demo.sh flood
run lab/demo.sh watch $WATCH
pause

step 3 "Nạp XDP và chặn attacker" "Nạp chương trình ở chế độ native, thêm rule chặn IP attacker. Drop ≈ số gói tới, CPU giảm còn khoảng 30–50, client vẫn vào web. Xem Grafana: drop_ip vọt lên. (Chụp Hình 3.3 và Hình 4.4 ở bước này.)"
run fw load --iface "$IF" --mode native
run fw status
run fw block-ip 10.10.1.66/32
run lab/demo.sh flood
run lab/demo.sh watch $WATCH
run docker exec $CL curl -s http://10.10.2.20/
pause

step 4 "Đổi rule khi đang flood" "Thêm và xóa rule port ngay khi đang chạy, không nạp lại chương trình; flood vẫn bị drop liên tục."
run fw block-port tcp 8080
run fw list
run fw stats
run docker exec $CL curl -s http://10.10.2.20/
run fw unblock-port tcp 8080
pause

step 5a "iptables, 1 rule" "Gỡ XDP, đặt 1 rule DROP ở bảng filter FORWARD. CPU khoảng 35–60, gần ngang XDP."
run lab/demo.sh use ipt-legacy-filter
run lab/demo.sh watch $WATCH
pause

step 5b "iptables, 10 000 rule" "Rule khớp attacker đặt cuối: mỗi gói so 10 nghìn rule, chỉ còn khoảng 10–20 nghìn gói/s, CPU bão hòa."
run lab/demo.sh use ipt-legacy-filter 10000
run lab/demo.sh watch $WATCH
pause

step 5c "XDP, 10 000 rule" "Cùng 10 nghìn rule nhưng tra bằng LPM trie: trở lại khoảng 200 nghìn gói/s."
run lab/demo.sh use xdp-native 10000
run lab/demo.sh watch $WATCH
run lab/demo.sh stop
run lab/demo.sh clear
pause

step 6 "Kết quả benchmark và hạn chế" "Chuyển sang slide: Đo 1, Đo 2, Đo 3, rồi slide Hạn chế."
[ "$MODE" = enter ] && pause

T=$(( $(date +%s) - T0 ))
printf '\n%sXong. Tổng thời gian: %d phút %02d giây%s (điền vào SC-009). Tắt lab: make down\n' "$B$G" $((T / 60)) $((T % 60)) "$N"
