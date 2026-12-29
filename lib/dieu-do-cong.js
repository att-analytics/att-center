/* 29/12/2026 – Hai trang Kiểm tra điều độ, Ghi neo SPVB: gửi việc và nhận kết quả qua cổng CSDL (cổng 0.18, công tắc trang_dieu_do).
   Dùng:  const duongCong = dieuDoCong(gas)   với gas(action, data) = hàm gọi Apps Script của trang.
          await duongCong(action, data)       -> null nếu phần này còn chạy qua Apps Script, không thì trả lời cùng dạng với Apps Script.
   Đăng nhập, đăng xuất, xin vé vẫn qua Apps Script. Vé chỉ giữ trong bộ nhớ của trang. */
function dieuDoCong(gas) {
  let ve = null, nguon = null;                       // ve = {url, ve, het_han}; nguon = {csdl, luc}
  const HOI_LAI = 2 * 60 * 1000, NHO = "att_dieu_do_csdl";      // NHO: ý lần trước trên máy này, dùng khi cổng không trả lời
  const nhoDoc = () => { try { return localStorage.getItem(NHO); } catch (e) { return null; } };
  const datNguon = csdl => { nguon = { csdl, luc: Date.now() }; try { localStorage.setItem(NHO, csdl ? "1" : "0"); } catch (e) {} };

  async function layVe(moi) {
    if (!moi && ve && ve.het_han - Date.now() > 5 * 60 * 1000) return ve;
    const r = await gas("csdl_ve");                  // phiên hết hạn: gas tự mở khung đăng nhập và ném lỗi "expired"
    if (!r || !r.ok) { const e = new Error((r && r.message) || "Không lấy được vé vào máy chủ dữ liệu."); e.chuaCai = !!(r && r.chua_cai); throw e; }
    return (ve = r);
  }
  async function cong(path, opts) {
    for (let lan = 0; ; lan++) {
      const v = await layVe(lan > 0);
      let res;
      try { res = await fetch(v.url + path, Object.assign({ cache: "no-store" }, opts, { headers: { Authorization: "Bearer " + v.ve } })); }
      catch (e) { throw new Error("Không kết nối được máy chủ ATS 03: máy có thể đang tắt hoặc mất mạng. Thử lại sau ít phút."); }
      const j = await res.json().catch(() => null);
      if (res.status === 401 && j && j.het_ve && lan === 0) continue;
      if (!j) throw new Error(`Máy chủ ATS 03 trả lời lỗi (mã ${res.status}). Thử lại sau ít phút.`);
      return { ma: res.status, j };
    }
  }
  /** Công tắc đang ở CSDL? Hỏi lại mỗi 2 phút. Không đọc được thì theo lần biết gần nhất; chưa biết lần nào thì báo lỗi, không đoán. */
  async function dungCsdl() {
    if (nguon && Date.now() - nguon.luc < HOI_LAI) return nguon.csdl;
    try {
      const { ma, j } = await cong("/van-hanh/nguon");
      if (ma !== 200 && ma !== 404) throw new Error(j.message || `Máy chủ ATS 03 trả lời lỗi (mã ${ma}).`);
      datNguon(ma === 200 && (j.nguon || {}).trang_dieu_do === "csdl");
    } catch (e) {
      if (e.message === "expired") throw e;
      if (e.chuaCai) datNguon(false);
      else {
        if (!nguon && nhoDoc() === null) throw e;
        nguon = { csdl: nguon ? nguon.csdl : nhoDoc() === "1", luc: Date.now() - HOI_LAI + 20000 };     // 20 giây sau hỏi lại
      }
    }
    return nguon.csdl;
  }
  const nhiPhan = b64 => Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  const q = o => "?" + new URLSearchParams(o);
  const VIEC = {
    dd_status: d => ["/dieu-do/kiem-tra" + q({ have: d.have || "" })],
    dd_request: d => d.mode === "file" ? ["/dieu-do/kiem-tra" + q({ mode: "file", ten: d.name }), nhiPhan(d.data)] : ["/dieu-do/kiem-tra?mode=xuat", ""],
    neo_status: d => ["/dieu-do/ghi-neo" + q({ have: d.have || "", xem: d.xem || "" })],
    neo_request: d => ["/dieu-do/ghi-neo" + q({ ten: d.name }), nhiPhan(d.data)],
    neo_download: d => [`/dieu-do/ghi-neo/${encodeURIComponent(d.id)}/tep`],
  };

  async function goi(action, data) {
    if (!VIEC[action] || !(await dungCsdl())) return null;
    const [path, than] = VIEC[action](data || {});
    return (await cong(path, than === undefined ? {} : { method: "POST", body: than })).j;
  }
  goi.xoaVe = () => { ve = null; nguon = null; };
  return goi;
}
