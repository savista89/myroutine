# 행복한 하루

개인용 루틴 웹앱. 빌드 도구 없는 정적 사이트이며 iPhone Safari의 "홈 화면에 추가"로 앱처럼 씁니다.
데이터는 폰 브라우저의 `localStorage`에만 저장됩니다. 설정 > 백업에서 가끔 내보내기를 해두세요.

## 개발

```bash
npm test                                   # 계산 로직 테스트 (Node 내장)
python -m http.server 8080 --bind 127.0.0.1  # http://localhost:8080 에서 확인
node scripts/make-icons.mjs                # 아이콘을 다시 만들 때
```

주소 뒤에 `?debug`를 붙이면 콘솔에서 `__setToday('YYYY-MM-DD')`로 날짜를 바꿔 볼 수 있습니다.

## 배포 (GitHub Pages)

1. GitHub에서 새 저장소를 만들고 `git remote add origin <주소>` 후 `git push -u origin phase1`.
2. 저장소 Settings > Pages에서 배포할 브랜치와 `/ (root)`를 고르고 저장.
3. iPhone Safari로 배포 주소를 열고 공유 버튼 > "홈 화면에 추가".

## 고쳐서 다시 올릴 때

`sw.js`의 `VERSION`을 올려야 폰이 새 파일을 받습니다. 올린 뒤 앱을 한 번 완전히 닫았다 열면 반영됩니다.

## 글씨체

Pretendard Variable (SIL Open Font License 1.1). 파일은 `fonts/`에 있고 라이선스 전문은 `fonts/Pretendard-OFL.txt`입니다.
처음 설치할 때 약 2MB를 한 번 받아 오프라인 캐시에 저장합니다.

## 캘린더 알람

습관 편집 화면에서 "알림 시간"을 정하고, 설정의 "캘린더로 내보내기"를 누르면 `.ics` 파일이 만들어집니다.
열린 화면에서 "모두 추가"를 누르면 매주 반복 일정(10분)과 정시 알람이 캘린더에 들어갑니다.
시간대 없이 만들어서 폰의 시계를 따라갑니다. 습관마다 고정 번호가 있어서 다시 내보내면 같은 일정이 갱신됩니다.
지운(보관한) 습관의 일정은 캘린더에서 직접 지워야 합니다.

`sw.js`의 `FILES`에 새 스크립트를 꼭 추가하세요. `npm test`가 빠진 파일을 알려줍니다.
