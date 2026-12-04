export function formatDuration(sec: number): string {
  if (sec <= 0) return "0 分钟";
  if (sec < 60) return `${sec} 秒`;
  const totalMin = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (totalMin < 60) {
    return remSec > 0 && totalMin < 10 ? `${totalMin}分${remSec}秒` : `${totalMin} 分钟`;
  }
  const hours = Math.floor(totalMin / 60);
  const mins = totalMin % 60;
  return mins > 0 ? `${hours}小时${mins}分` : `${hours} 小时`;
}

export function formatStudyMinutes(sec: number): number {
  if (sec <= 0) return 0;
  return Math.max(1, Math.round(sec / 60));
}

export function formatClock(iso: string): string {
  return new Date(iso).toLocaleTimeString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatClockFromMs(ms: number): string {
  return new Date(ms).toLocaleTimeString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function formatScore(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export function formatDeltaPercent(delta: number | null): string | undefined {
  if (delta === null) return undefined;
  if (delta === 0) return "0%";
  const sign = delta > 0 ? "+" : "-";
  const abs = Number.isInteger(Math.abs(delta))
    ? String(Math.abs(delta))
    : Math.abs(delta).toFixed(1);
  return `${sign}${abs}%`;
}

export function parseLocalDate(dateStr: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
  if (!m) return undefined;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const dt = new Date(year, month - 1, day);
  if (Number.isNaN(dt.getTime())) return undefined;
  return dt;
}

export function formatLocalDateStr(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function shiftLocalDateStr(dateStr: string, deltaDays: number): string {
  const base = parseLocalDate(dateStr);
  if (!base) return dateStr;
  return formatLocalDateStr(
    new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays),
  );
}

export function diffLocalDateDays(startStr: string, endStr: string): number {
  const s = parseLocalDate(startStr);
  const e = parseLocalDate(endStr);
  if (!s || !e) return 0;
  const sUtc = Date.UTC(s.getFullYear(), s.getMonth(), s.getDate());
  const eUtc = Date.UTC(e.getFullYear(), e.getMonth(), e.getDate());
  return Math.round((eUtc - sUtc) / 86_400_000);
}
