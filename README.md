# K-Word AI

HWPX(한컴 OWPML, KS X 6101) 문서를 열고 편집·저장하는 AI 네이티브 한국어 워드프로세서. Windows 데스크톱(Tauri 2) 앱이며, Claude 글쓰기 도우미가 들어 있습니다.

## 설치 (Windows 10/11)

GitHub Releases 또는 CI 산출물에서 MSI 설치 파일(`.msi`) 또는 NSIS 설치 파일(`-setup.exe`)를 받아 실행합니다. 현재 설치 파일은 **코드 서명이 없어** SmartScreen 경고가 표시될 수 있습니다. 파일 무결성은 함께 배포되는 `SHA256SUMS.txt`로 확인할 수 있습니다(`Get-FileHash <파일> -Algorithm SHA256`).

## Claude 연결

앱 오른쪽 **AI** 탭에 Claude Console에서 발급한 API 키를 저장합니다. 키는 Windows 자격 증명 관리자에만 저장됩니다. 문서 내용은 "전송 동의"를 켜고 요청할 때만 보냅니다.

## 개발

```sh
pnpm install
pnpm check        # 포맷·린트·타입·테스트
pnpm dev          # 브라우저 미리보기 (AI·네이티브 파일 대화상자 없음)
pnpm --filter @kword/desktop tauri build   # Windows 설치 파일 (Rust·WebView2 필요)
```

구조와 규칙은 `CLAUDE.md`와 `docs/`(ARCHITECTURE, SECURITY, TEST_PLAN, adr/)를 참고하세요.

## 릴리스

`apps/desktop/src-tauri/tauri.conf.json`의 `version`과 같은 `v<버전>` 태그를 푸시하면 `.github/workflows/release.yml`이 설치 파일을 빌드하고, 설치→실행→제거 스모크 테스트 후 초안 릴리스를 만듭니다. 서명용 저장소 비밀값: `WINDOWS_CERTIFICATE`(.pfx Base64), `WINDOWS_CERTIFICATE_PASSWORD`, `WINDOWS_CERTIFICATE_THUMBPRINT`, `WINDOWS_TIMESTAMP_URL` — 없으면 서명 없이 빌드합니다.

## 라이선스 고지

`third_party/python-hwpx`의 빈 문서 템플릿은 Apache-2.0 (python-hwpx 7.3.1).
