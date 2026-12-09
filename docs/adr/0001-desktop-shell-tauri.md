# ADR 0001 — 데스크톱 셸: Tauri 2
- 상태: 제안됨 (2026-12-09)
## 맥락
Windows 배포가 1차 목표. 요청서는 Electron 또는 Tauri를 권장. 성능 핵심 처리는 Rust 권장.
## 결정
Tauri 2를 사용한다.
## 근거
- Rust 백엔드가 기본 구조라 HWPX 검증·파일 처리·AI 키 보관을 프런트엔드 밖(Rust)에 둘 수 있다.
- Windows 10(2018년 4월 이후)·11은 WebView2 런타임이 OS에 포함되어 있다 ([Tauri 문서](https://v2.tauri.app/distribute/windows-installer/)).
- MSI(WiX v3)와 NSIS 설치 파일을 지원한다 (같은 문서).
## 결과와 위험
- 렌더링 엔진이 OS의 WebView2(Chromium 계열)에 의존 → 사용자마다 WebView2 버전이 다를 수 있음. 필요시 `fixedVersion` 모드(약 180MB 추가, 같은 문서)로 고정 가능.
- MSI는 Windows에서만 빌드 가능 → Windows CI 러너 필요.
## 대안
Electron: Chromium을 번들해 렌더링 일관성이 높지만 배포 크기가 크고 백엔드가 Node.js. 레이아웃 정확도 문제가 WebView2 차이에서 발생하면 재검토.
