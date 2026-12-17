/** 조회 중에만 사용한다. 짧은 응답은 깜빡이지 않도록 CSS로 150ms 기다린다. */
export default function QueryDots() {
  return <span className="motion-loading" role="status">
    <span className="sr-only">불러오는 중</span>
    <i aria-hidden /><i aria-hidden /><i aria-hidden />
  </span>;
}
