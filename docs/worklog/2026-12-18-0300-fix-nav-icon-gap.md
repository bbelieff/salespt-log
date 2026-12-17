# fix/nav-icon-gap — PC 메뉴 선택 아이콘이 글자에 붙던 것

- 요청: belie 2026-12-18 「탭을 눌렀을 때 아이콘이 커지는데 텍스트랑 딱 붙어 보기 안 좋다」.
- 원인: 선택 배지(34px)가 20px 자리 위에 겹쳐 그려져 양옆으로 넘쳤다.
- 변경: 메뉴 아이콘 자리를 선택 여부와 관계없이 28px 로(components/desktop/NavSymbol.tsx · DesktopNav.tsx · app/approved-motion.css). PC 만, 폰 메뉴 그대로.
- 검증: 같은 CSS 로 만든 합성 화면에서 간격·글자 정렬 확인. check.sh(커밋 훅).
- 복구: revert.
