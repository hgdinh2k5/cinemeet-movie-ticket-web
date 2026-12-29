import { useEffect } from "react";
import { Link, NavLink, useParams } from "react-router-dom";
import Header from "../../components/layout/Header";
import Footer from "../../components/layout/Footer";
import UiIcon from "../../components/common/UiIcon";
import { informationNavigation, informationPages } from "./informationContent";
import "./InformationPage.css";

export default function InformationPage() {
  const { slug } = useParams();
  const page = Object.hasOwn(informationPages, slug) ? informationPages[slug] : null;
  useEffect(() => {
    const previous = document.title;
    document.title = `${page?.title || "Không tìm thấy nội dung"} | CINEMAX`;
    window.scrollTo({ top: 0, behavior: "instant" });
    return () => { document.title = previous; };
  }, [page]);
  return <div className="cx-page cx-information-page"><Header /><main className="cx-container cx-library-main">
    {!page ? <div className="cx-state"><h1>Chưa có nội dung này</h1><p>Chọn một mục trong trung tâm thông tin để tiếp tục.</p><Link to="/info/help" className="cx-button">Trung tâm thông tin</Link></div> : <>
      <Link to="/" className="cx-info-back"><UiIcon name="left" /> Trang chủ</Link>
      <header className="cx-info-heading"><span className="cx-eyebrow"><UiIcon name={page.icon} /> {page.category}</span><h1>{page.title}</h1><p>{page.intro}</p></header>
      <div className="cx-info-layout"><aside><nav aria-label="Trung tâm thông tin"><span>TRUNG TÂM THÔNG TIN</span>{informationNavigation.map(([key, title]) => <NavLink key={key} to={`/info/${key}`} className={({ isActive }) => isActive ? "is-active" : ""}>{title}<UiIcon name="right" /></NavLink>)}</nav>
        <div className="cx-info-help"><UiIcon name="headphones" /><h2>Cần hỗ trợ thêm?</h2><p>Gửi vấn đề của bạn để được tiếp nhận và theo dõi.</p><Link to="/support">Gửi yêu cầu <UiIcon name="arrow" /></Link></div></aside>
        <article className="cx-info-article">{page.sample && <p className="cx-info-sample">Nội dung mẫu cho bản dùng thử. Thông tin chính thức sẽ được cập nhật trước khi phát hành dịch vụ.</p>}
          {page.faq ? <div className="cx-info-faq">{page.faq.map(([question, answer], i) => <details key={question} open={i === 0 ? true : undefined}><summary>{question}<UiIcon name="right" /></summary><p>{answer}</p></details>)}</div> :
            page.sections.map(section => <section key={section.title}><h2>{section.title}</h2>{section.paragraphs.map(text => <p key={text}>{text}</p>)}</section>)}
          <div className="cx-info-action"><div><span className="cx-eyebrow">TIẾP TỤC CÙNG CINEMAX</span><p>Một trải nghiệm trọn vẹn, từ tìm phim đến buổi chiếu.</p></div><Link to={page.action[1]} className="cx-button cx-button-primary">{page.action[0]}<UiIcon name="arrow" /></Link></div>
        </article></div></>}
  </main><Footer /></div>;
}
