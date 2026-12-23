# Ride Beta

스키·스노보드 라이딩 기록 앱 (아이폰, 안드로이드). 한국 스키장 13곳의 슬로프와 리프트를 알고 있습니다.

지금 되는 것

- 총 이동거리(활강만 합산), 내려온 횟수, 활강별 거리·최고속력·시간, 내려온 높이
- 화면을 끄고 주머니에 넣어도 계속 기록
- 리프트에서 폰을 켜면 "방금 활강" 기록이 바로 보임
- 하루 동선을 지도 위에 선으로 그리기
- 내 프로필 (사진, 이름)
- 날짜별 기록, GPX 내보내기

다음 순서: 팀 위치 공유와 핑 → 로그인과 서버 저장 → 꾸미기와 출시 준비

## 실행

```bash
npm install
npm run web        # 브라우저에서 화면만 미리보기 (데모 라이딩 버튼)
npm test           # 엔진 테스트
npm run typecheck
```

GPS 기록은 실제 폰에 설치해야 동작합니다. Expo Go 앱으로는 안 됩니다.

### 안드로이드 설치 파일(APK) 만들기

Java 17과 Android SDK가 있는 컴퓨터에서:

```bash
npx expo prebuild --platform android
cd android && ./gradlew :app:assembleRelease -PreactNativeArchitectures=arm64-v8a
```

빌드 명령 앞에 `EXPO_PUBLIC_DEMO=1`을 붙이면 데모 버튼이 들어가서, 에뮬레이터로 화면을 볼 수 있습니다.
이 값을 바꿔서 다시 빌드할 때는 `:app:createBundleReleaseJsAndAssets --rerun`을 함께 넣어야 이전 결과를 다시 쓰지 않습니다.

`android/app/build/outputs/apk/release/app-release.apk`가 나옵니다. 테스트용 키로 서명되므로 스토어에는 올릴 수 없고,
나중에 정식 키로 서명한 앱을 설치하려면 이 앱을 먼저 지워야 합니다(폰 안의 기록도 지워지니 GPX로 먼저 내보내기).

### Expo 서버에서 만들기 (아이폰 포함)

```bash
npx eas-cli@latest login
npx eas-cli@latest init
npx eas-cli@latest build --profile preview --platform android
```

아이폰은 유료 Apple Developer 계정이 있어야 하고, 먼저 `npx eas-cli@latest device:create`로 폰을 등록한 뒤
`--platform ios`로 빌드합니다.

## 슬로프에서 확인할 것

1. 첫 리프트를 타기 전에 "라이딩 시작"을 누르고 "앱을 사용하는 동안 허용"을 고른다.
2. 화면을 끄고 평소처럼 탄다. 아이폰은 앱을 위로 밀어서 완전히 끄면 기록이 멈춘다(안드로이드는 계속된다).
   차를 타기 전에는 "끝내기"를 누른다.
3. 탈 때마다 슬로프 이름과 횟수를 메모하고, 앱의 "한 번씩 보기"와 비교한다.
4. 시작과 끝의 배터리 %를 적는다.
5. 끝난 뒤 GPX로 내보낸다. `npm run replay -- 파일.gpx`로 같은 기록을 엔진에 다시 넣어볼 수 있다.

안드로이드에서 기록이 중간에 끊기면 설정 → 앱 → Ride Beta → 배터리를 "제한 없음"으로 바꾼다.

## 구조

| 폴더 | 하는 일 |
|---|---|
| `src/core` | 기록 엔진. 화면과 폰 기능을 모르는 순수한 계산 코드 |
| `src/tracking` | 백그라운드 GPS 기록(안드로이드와 아이폰이 다름), 실시간 화면 갱신, 데모 라이딩 |
| `src/storage` | 폰 안의 데이터베이스(SQLite) |
| `src/app` | 화면 (Expo Router) |
| `src/data/resorts.json` | 슬로프·리프트 좌표. `npm run resorts`로 새로 받는다 |

GPS 값은 받는 즉시 저장되고, 통계는 저장된 값에서 매번 다시 계산합니다. 그래서 엔진을 고치면 지난 기록도 같이
정확해집니다.

## 정확도

실제 슬로프 좌표 위에 GPS 오차를 섞어 만든 **가상 라이딩** 결과입니다 (`npm run accuracy`, 13곳 × 6일).
실제 폰으로 잰 값이 아니므로 슬로프 테스트로 다시 확인해야 합니다.

| GPS 상태 | 횟수가 맞은 날 | 거리 오차 | 최고속력 오차 |
|---|---|---|---|
| 좋음 (약 3m) | 78/78 | 1.6% | 2.0 km/h |
| 보통 (약 5m) | 78/78 | 1.8% | 1.7 km/h |
| 나쁨 (약 9m, 잦은 끊김) | 78/78 | 4.5% | 1.8 km/h |

## 데이터 출처

슬로프·리프트: © OpenStreetMap contributors (ODbL), [OpenSkiMap](https://openskimap.org)
