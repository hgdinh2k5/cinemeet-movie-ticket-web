import "./SeatRulesGuide.css";

const examples = [
  { name: "Chừa 1 ghế ngoài mép", seats: ["empty", "selected", "selected", "empty", "empty"], valid: false, reason: "Còn 1 ghế lẻ sát mép hàng." },
  { name: "Chừa 1 ghế ở giữa", seats: ["booked", "empty", "selected", "selected", "empty", "empty"], valid: false, reason: "Còn 1 ghế lẻ giữa ghế đã đặt và ghế chọn." },
  { name: "Đặt sát mép hàng", seats: ["selected", "selected", "empty", "empty"], valid: true, reason: "Không chừa ghế lẻ." },
  { name: "Đặt sát ghế đã đặt", seats: ["booked", "selected", "selected", "empty", "empty"], valid: true, reason: "Không tạo khoảng hở." },
  { name: "Còn 2 ghế liền nhau", seats: ["booked", "empty", "empty", "selected", "selected"], valid: true, reason: "Cụm 2 ghế trống hợp lệ." },
];
const labels = { booked: "Đã có người đặt", selected: "Ghế bạn chọn", empty: "Ghế còn trống" };

export default function SeatRulesGuide() {
  return (
    <section className="seat-rules-guide" aria-labelledby="seat-rules-title">
      <h4 id="seat-rules-title">Quy tắc chọn ghế</h4>
      <p>Không để lại một ghế trống lẻ ở mép hàng hoặc giữa các ghế đã đặt và ghế bạn chọn.</p>
      <div className="seat-rules-legend">
        {Object.entries(labels).map(([type, label]) => (
          <span key={type}><i className={`rule-seat ${type}`} aria-hidden="true" />{label}</span>
        ))}
      </div>
      <div className="seat-rules-table-wrap">
        <table>
          <thead><tr><th>Tình huống</th><th>Sơ đồ minh họa</th><th>Kết quả</th></tr></thead>
          <tbody>
            {examples.map(({ name, seats, valid, reason }) => (
              <tr key={name}>
                <td>{name}</td>
                <td><div className="rule-seat-row" role="img" aria-label={seats.map(s => labels[s]).join(", ")}>
                  {seats.map((type, index) => <i key={index} className={`rule-seat ${type}`} aria-hidden="true" />)}
                </div></td>
                <td><strong className={valid ? "rule-valid" : "rule-invalid"}>{valid ? "Hợp lệ" : "Không hợp lệ"}</strong><br />{reason}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
