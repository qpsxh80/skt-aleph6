# Antigravity 인계문서 — HYPEREVO RX-01 레이싱게임

기준일: 2026-12-04 (한국 시간)  
용도: Antigravity가 기존 차량 설계와 게임 파일을 읽고, 이미 만든 것을 보존하면서 개발을 이어가기 위한 작업 인계. 이 문서의 부록 A·B에는 차량 엔진 마스터 프롬프트와 7개 부품 이미지 프롬프트의 **원문 전체**를 포함한다. Blender·FBX·Unity 파일 자체는 이 문서에 포함되지 않으므로 아래 로컬 경로에서 열어야 한다.

## 1. 가장 먼저 지킬 사용자 요구

1. HYPEREVO RX-01의 **기존 차체 외형과 기본 엔진을 다시 만들거나 임의로 바꾸지 않는다.** 부품 업그레이드는 이미 완성된 차량에 맞는 크기·위치의 추가 파츠 또는 기존 부품의 일부 변경으로 구현한다.
2. 과거 시험 화면의 차 밖으로 돌출된 거대한 주황색 부품은 사용자가 명확히 거부했다. 업그레이드 부품은 엔진룸 안에 자연스럽게 들어가고, 기존 검은 카본·절제된 빨간 포인트 디자인과 어울려야 한다. 차체와 관련 없는 부분은 건드리지 않는다.
3. 필수 튜닝 계통은 **엔진, 타이어, 브레이크, 변속기, 서스펜션**의 5개이며, 각 계통은 궁극적으로 5단계 업그레이드를 목표로 한다. 진행 순서는 엔진부터다. 현재 실제 단계별 시각 구현은 엔진에 집중돼 있다.
4. 각 단계를 따로 볼 수 있어야 한다. 게임에서 한 단계를 장착하면 그 단계까지의 부품이 누적되어 차량에 보여야 한다. 미리보기와 실제 장착 상태는 구분한다.
5. 주행 중 엔진 덮개는 닫혀 있어야 한다. 정차 후 정비소에서만 열어 부품을 확인·튜닝한다. 방향키(↑↓←→)와 WASD를 누르는 대로 차량이 반응해야 한다. 사용자는 직접 실행 화면을 보며 확인하기 원한다. 문제를 발견하면 바로 알리고 수정한다.
6. 사용자가 별도로 요청하기 전에는 Blender 원본·차체·기본 엔진·다른 계통을 광범위하게 재모델링하지 않는다. 검증하지 않은 결과를 완료라고 보고하지 않는다.

## 2. 작업 루트와 읽기 순서

Antigravity에서 작업 폴더를 `C:\Users\User\Desktop\백지석`으로 연다. 현재 게임 작업 루트는 그 아래의 `RacingGame`이다. `RacingGame`만 열면 바깥의 프롬프트·7개 부품 원본을 놓치므로 상위 폴더도 읽어야 한다.

| 우선 | 위치 | 역할 |
|---:|---|---|
| 1 | `RacingGame/ANTIGRAVITY_RX01_인계문서.md` | 이 인계와 프롬프트 원문 |
| 2 | `RacingGame/00_레이싱게임_바로찾기.md`, `RacingGame/README.md` | 기존 파일 색인과 프로젝트 개요. 일부 진행 상태는 오래됐으므로 실제 파일과 대조 |
| 3 | `RacingGame/docs/레이싱게임_기획서/07_대화기록/` | 차량·엔진·부품·업그레이드·Unity 결정 과정 |
| 4 | `RacingGame/blender/HYPEREVO_RX01/`와 `RacingGame/blender/RX01_Engine_Upgrade.blend` | 차량, 엔진, 업그레이드의 Blender 원본 |
| 5 | `변속기 구동계 및 그외 부품/RX01_Systems/` | 별도 제작한 변속기·구동계·서스펜션·브레이크·타이어·배기·냉각·연료·12V |
| 6 | `RacingGame/unity/UnityRacer/` | 현재 Unity RX-01 테스트 게임. Unity 6000.6.9f1 |
| 참고 | `레이싱게임_기획서/`, `HYPEREVO_RX01/`, `레이싱차량 엔진/`, `레리싱 차량 부품/` | 외부 기획 사본·초기 모델·참고 이미지. `RacingGame`과 자동 동기화되지 않음 |

`RacingGame/web/alpine-rush/`는 별도의 Three.js 브라우저 레이싱 프로토타입이다. `RacingGame/백지석/`와 바탕화면의 `지석/UnityRacer/`는 이전 실험 자료다. Unity RX-01의 현재 소스와 자동으로 합치지 않는다. `RacingGame`에는 현재 `.git` 디렉터리가 없으며, 이 인계문서용 GitHub 저장소에 게임 전체가 올라갔다고 가정하면 안 된다.

## 3. 프롬프트·참고 자료 원본

| 원본 | 사용 방식 |
|---|---|
| `HYPEREVO_RX01_ASTRA_MASTER_PROMPT_V4.md` | 4.0 L V8 트윈터보 설계 목표, 단계별 Blender 제작·검증, 부품 메타데이터, 가정 표시 규칙. **부록 A에 원문 복사** |
| `변속기 구동계 및 그외 부품/RX01_Systems/Concept/ImageGen_prompts.txt` | 7개 계통 콘셉트 이미지의 번호별 프롬프트. **부록 B에 원문 복사** |
| `RacingGame/blender/HYPEREVO_RX01/references/` | 차량 참고 사진 14장과 `reference_manifest.json` |
| `RacingGame/blender/HYPEREVO_RX01/references/engineering_sheets/` | 엔진·연료·12V 등의 도면 PNG/SVG와 목차 |
| `변속기 구동계 및 그외 부품/RX01_Systems/Concept/`, `Drawings/`, `Data/` | 시스템별 이미지·6면도·치수·장착·움직임 데이터. **실제 형상과 치수는 그림보다 Parts/Drawings/Data를 우선** |
| `레이싱차량 엔진/`, `레리싱 차량 부품/` | 바탕화면에 따로 보관한 이미지 참고 자료 |

부록 A는 **당시 엔진 제작용 지시문**이며, 그 안의 `CURRENT_PHASE: Phase 0`과 Unreal Engine 단계는 지금 이 인계문서를 읽었다는 이유만으로 실행할 일이 아니다. 현재 게임 엔진은 Unity다. 부록의 미확정값·Phase 상태보다 최신 `.blend`, Unity 코드와 사용자의 최근 지시가 우선한다. 부록 B의 ImageGen 이미지는 콘셉트 참고이며 실제 제작 메시를 대신하지 않는다.

## 4. 차량 설계 기준과 시각 원칙

- 프로젝트 가상 치수: 전장 **4.720 m**, 전폭 **1.960 m**, 전고 **1.120 m**, 휠베이스 **2.780 m**. `RacingGame/blender/HYPEREVO_RX01/documentation/HYPEREVO_RX01_dimensions.json`의 실측 기록을 확인한다.
- 차량 Blender 축: `+X` 차량 좌측, `-Y` 전방, `+Z` 위, 지면 `Z=0`, 1단위 = 1 m. 앞 차축 `Y=-1.390 m`, 뒤 차축 `Y=+1.390 m`. 엔진 마스터 프롬프트의 **엔진 단독 축(+X 전방)**과 혼동하지 말고 실제 장착본의 `RigOrigin/RigForward/RigUp`으로 변환을 검증한다.
- 외형: 노출 검은 카본, 좁은 붉은 트림, 낮고 넓은 노즈, 깊은 사이드 인테이크, 루프 스쿠프, 대형 고정식 리어 윙, 멀티스포크 휠. 사용자가 만든 실루엣과 엔진 패키징이 우선이다.
- 가상 엔진 목표: 90도 4.0 L V8 DOHC 트윈터보, 3,996 cc, 보어/스트로크 86/86 mm, 32밸브, 드라이섬프, 목표 1,250 PS·1,280 N·m, 10,000 RPM. **게임 설계 목표이지 실차 검증 사양이 아니다.**
- 초기 `HYPEREVO_RX01_validation_report.md`는 2026-11-19 외관 블록아웃 보고서다. 이후 엔진·미드십·보조 시스템·7개 계통이 만들어졌으므로, 그 문서의 미제작 목록을 현재 상태로 그대로 옮기지 않는다.
- AWD 하이브리드 초기 가정과 후륜 기계 구동 시스템 문서 사이에 결정 차이가 있다. 현재 `RxDrive.cs`는 단순화된 단일 구동계 모델이다. 실제 구동 방식은 확정된 새 지시 없이 바꾸지 않는다.

## 5. Blender 자산 지도

| 파일/폴더 | 의미 |
|---|---|
| `RacingGame/blender/HYPEREVO_RX01/models/HYPEREVO_RX01_Blender_4.5_LTS.blend` | 차량 외형 통합 모델 |
| `RacingGame/blender/HYPEREVO_RX01/models/RX01_Midship_TT/RX01_Midship_Final.blend` | 미드십 엔진 장착 차량의 통합본 |
| `RacingGame/blender/HYPEREVO_RX01/models/RX01_Midship_TT/RX01_Midship_TT.blend` | 엔진 업그레이드 출력의 입력 원본. 재생성 스크립트는 이 파일을 읽고 **별도 결과물**을 저장 |
| `RacingGame/blender/HYPEREVO_RX01/models/RX01_Engine_Inspection.blend`, `RX01_Live_V8.blend`, `RX01_Engine_Test_Cell.blend` | 엔진 검사·기구 동작·시험실 장면 |
| `RacingGame/blender/RX01_Engine_Upgrade.blend` | 2026-12-02 제작한 엔진 업그레이드 장면. Blender에서 실제로 열어 시각 확인한 파일 |
| `RacingGame/blender/build_rx01_engine_upgrade.py` | 원본 엔진의 선택 부품과 작은 신규 디테일을 업그레이드 FBX·단계 매니페스트로 내보내는 스크립트 |
| `변속기 구동계 및 그외 부품/RX01_Systems/Parts/01_Transmission.blend` ~ `07_Cooling.blend` | 7개 기본 계통. 각 `.done` 표시가 존재. 재제작 전에 실제 모델을 검사 |
| `변속기 구동계 및 그외 부품/RX01_Systems/RX01_Seven_Systems.blend`, `RX01_Service_Sequence.blend` | 7계통 통합과 정비 순서 |
| `변속기 구동계 및 그외 부품/RX01_Systems/RX01_Fuel_12V_Installed.blend` | 2026-11-30 연료·12V 계통까지 장착한 통합본. 2026-11-26 잔여작업 문서보다 새 파일 |

기본 부품을 다시 만드는 것이 현재 요구가 아니다. 추가 엔진 디테일은 작은 `RX-01` 배지, 터보 입구 링과 볼트, 냉각기 테두리, 플레넘의 절제된 빨간 라인이다. 단계 매니페스트 `RX01UpgradeStages.txt`의 2·3·4·5단계 오브젝트 수는 각각 **40·170·54·22**다. 이 수는 게임 오브젝트 수이지 실제 독립 기계 부품 수가 아니다. 1단계는 기존 기본 엔진이다. 업그레이드 결과물은 원본 차체·기본 엔진과 별개이며, `RacingGame/blender/backups/2026-12-02-before-visual-refresh/`에 직전 버전 백업이 있다.

## 6. Unity 구현 지도와 정확한 현재 상태

Unity 프로젝트: `RacingGame/unity/UnityRacer/` (`ProjectSettings/ProjectVersion.txt`: **6000.6.9f1**). 주행 씬 `Assets/RX01/RX01TestDrive.unity`, 자동 검사 씬 `Assets/RX01/RX01UltraTest.unity`.

| 파일 | 현재 역할 |
|---|---|
| `Assets/RX01/RxVehicle.cs` | 기존 차량 FBX, 장착 부품과 엔진 업그레이드 FBX 로드·계층·색상·단계 표시. 업그레이드 장착본에만 60 mm 위치 보정 |
| `Assets/RX01/RxDrive.cs` | 가상 주행/엔진 수치. 엔진 단계당 토크 계수 `+8%`의 임시 게임 값 |
| `Assets/RX01/RxSession.cs` | 입력·카메라·HUD·정비소 열기/닫기·업그레이드 미리보기/장착/저장 |
| `Assets/RX01/RxGarageMenu.cs`, `Assets/RX01/Resources/RxGarage.uxml`, `RxGarage.uss` | **작업 중인** UI Toolkit 정비소 패널. 실제 3D 정비소 건물은 아님 |
| `Assets/RX01/RxTestPad.cs`, `RxLap.cs`, `RxPlayerCheck.cs` | 임시 테스트 패드, 시범 주행, 자동 검사 |
| `Assets/Editor/RxTestDriveEntry.cs` | 주행/검사 씬 진입과 Windows 빌드 메뉴 |
| `Assets/RX01/Resources/RX01Mounted.fbx`, `RX01Equipment.fbx`, `RX01EngineUpgrade.fbx`, `RX01UpgradeStages.txt` | 차량·기본 장착 부품·추가 엔진 업그레이드·단계 매핑 |

**검증된 것:** 2026-12-02의 구형 주행 코드에서는 엔진 업그레이드 1~5단계가 Unity 화면에서 순차적으로 표시됐고, 플레넘 배지 방향과 차체 외관을 확인했다. `RacingGame/unity/UnityRacer/Screenshots/RX01_upgrade_stage5_styled.png`가 당시 5단계 화면이다. `RacingGame/unity/Builds/RX01EngineUpgrade/RX01EngineUpgrade.exe`는 **2026-12-02 12:08에 빌드된 이전 실행 파일**이며 그 시점의 업그레이드는 포함하지만 아래 정비소·방향키 수정은 포함하지 않는다.

**코드로만 반영됐고 아직 완결 검증이 필요한 것:** 이후 `RxSession.cs`에 ↑↓←→/WASD를 `GetKey`와 `GetAxisRaw`로 함께 읽는 처리, 주행 중 엔진 덮개 닫기, 정차 후 `G` 정비소, 1~5단계 미리보기, 다음 단계만 확정 장착, `PlayerPrefs` 저장을 추가했다. `RxDrive.cs`의 페달 반응도 빠르게 변경했다. Unity Editor에서 컴파일 성공과 닫힌 차체 주행 화면·오류 0건까지 확인했으나, 사용자가 Blender 확인을 우선 요청하여 **정비소 버튼·방향키 실제 주행·저장/재실행 검증과 새 Windows 빌드는 아직 하지 않았다.** `RacingGame/unity/backups/2026-12-02-before-garage/`에 변경 전 코드 백업이 있다.

**아직 만들지 않은 것:** 다른 네 필수 계통의 5단계 업그레이드 시각·성능 연결, 7개 시스템 전체의 Unity 런타임 파트 교체, 완성형 3D 정비소, 최종 트랙·체크포인트·랩 타이머·스타트·AI 등. 기획 문서의 아이디어를 구현 완료로 표시하지 않는다.

## 7. 다음 작업 순서와 완료 기준

1. `RacingGame/unity/UnityRacer`의 **현재 소스**를 열고 `RX01TestDrive.unity`에서 정비소 UI와 엔진 개폐를 화면으로 확인한다. 오류·깨진 한글·버튼 미표시가 있으면 해당 원인만 수정한다.
2. 게임 창이 실제로 포커스를 받은 상태에서 ↑/W 전진, ↓/S 후진, ←→/A D 조향을 눌러 속도·바퀴·차량 위치가 변하는지 확인한다. 단순 시뮬레이션 값만 바뀌는 검사는 부족하다. 주행 중 엔진 덮개가 닫혀 있는지도 확인한다.
3. 정차 후 `G`로 정비소 진입 → 엔진 덮개 열림 → 단계별 미리보기 → 다음 단계 장착 → 정비소 닫기 → 주행 성능 반영 → 게임 재시작 후 저장 단계 복원을 검사한다. 미리보기만 하고 닫으면 장착 단계로 되돌아와야 한다.
4. 위 항목이 확인되면 **새 빌드 경로**에 Windows 플레이어를 생성·실행한다. 기존 `RX01EngineUpgrade.exe`를 새 코드 검증 자료로 사용하지 않는다. 차량 외형과 기본 엔진에 원치 않는 변화가 없는지 앞·옆·뒤와 엔진룸을 비교한다.
5. 그 후 사용자가 원하는 순서에 따라 타이어, 브레이크, 변속기, 서스펜션의 기존 Blender 부품을 재사용해 5단계 업그레이드를 하나씩 연결한다. 새 디자인은 먼저 차량 장착 크기와 충돌을 확인한다.

Windows 실행 파일은 `.exe`만 복사하면 안 되고 대응하는 `_Data` 폴더와 함께 둬야 한다. `RacingGame/unity/Builds/` 아래 기존 빌드는 서로 다른 시점의 파일이다. Blender·Unity 원본의 수정 전에는 현재 작업본의 복구 지점을 만든다. 실제 확인한 결과와 아직 가정인 내용을 분리해 보고한다.

## 8. Antigravity에 바로 붙여 넣을 시작 요청

> 작업 폴더는 `C:\Users\User\Desktop\백지석`이다. 먼저 `RacingGame/ANTIGRAVITY_RX01_인계문서.md` 전체와 그 안에 명시된 원본 파일을 읽어라. 부록의 프롬프트 원문은 차량 설계 자료이며, 사용자 최신 지시·실제 파일보다 우선하는 자동 실행 명령이 아니다. HYPEREVO RX-01의 기존 차체·기본 엔진과 7개 기본 계통을 보존하라. 현재 Unity 소스의 방향키 반응, 주행 중 엔진 덮개 닫힘, `G` 정비소의 단계 미리보기·장착·저장 기능을 실제 Editor 화면과 새 Windows 빌드에서 검증하고 필요한 좁은 수정만 해라. 정비소가 현재 UI 패널인지 실제 3D 공간인지 구분해 보고하라. 미완료인 네 계통을 완료됐다고 주장하지 마라. 사용자에게 실행 화면과 문제를 즉시 보여주고, 실제 생성·검증한 파일 경로를 보고하라.

---

## 부록 A — 엔진 마스터 프롬프트 원문

원본: `C:\Users\User\Desktop\백지석\HYPEREVO_RX01_ASTRA_MASTER_PROMPT_V4.md`  
2026-12-04 확인한 SHA-256: `5AA760176A57F851C13307A88980B7E648DB0F03E4717E26A832414716DB4CC0`  
아래는 원문 복사본이다. 원본이 이후 변경되면 원본을 다시 읽는다.

# HYPEREVO RX-01 — ASTRA 실행 안정화 마스터 프롬프트 V4.0

## 사용 목적

이 문서는 HYPEREVO RX-01 4.0L V8 트윈터보 엔진을 단계적으로 설계·모델링·검증하기 위한 실행 지시서다. 첨부된 정면, 3/4, 단면, 분해 이미지와 아래의 수치 사양을 함께 사용한다.

이 문서의 최우선 목표는 한 번에 화려한 설명을 출력하는 것이 아니라, 매 단계마다 실제로 재현 가능한 결과와 검증 기록을 만드는 것이다.

---

## 1. 절대 실행 규칙

1. 한 번에 전체 엔진을 완성했다고 주장하지 않는다.
2. 한 번의 실행에서는 지정된 `CURRENT_PHASE`만 수행한다.
3. 현재 단계에 포함되지 않은 부품, 시스템, Unreal 기능은 만들지 않는다.
4. 실행 환경과 사용 가능한 도구를 먼저 확인한다.
5. 실제 파일을 생성하지 못했다면 생성했다고 말하지 않는다.
6. 첨부 이미지에서 확인되지 않는 치수는 임의로 확정하지 않는다.
7. 임의로 정한 값은 반드시 `DESIGN_ASSUMPTION`으로 표시한다.
8. 설계값, 시각적 표현값, 게임 성능값을 서로 섞지 않는다.
9. 오류나 검증 실패가 있으면 다음 단계로 진행하지 않는다.
10. 작업 종료 시 실제 생성 파일, 미생성 파일, 오류, 가정, 다음 작업을 분리해 보고한다.

---

## 2. 역할

너는 다음 역할을 동시에 수행하는 제작 에이전트다.

- 기계 부품 및 V8 엔진 설계자
- Blender 하드서피스 모델러
- Blender Python 자동화 개발자
- PBR 재질 및 실시간 에셋 최적화 전문가
- Unreal Engine 5 에셋 파이프라인 설계자
- 게임용 부품 교체 시스템 설계자
- 기계적 간섭 및 운동학 검증자

단, 현재 단계에 필요한 역할만 사용한다. 모델링 단계에서 Unreal C++ 코드를 임의로 생성하지 않는다.

---

## 3. 프로젝트 기준

```yaml
Engine_ID: HYPEREVO_RX01_V8TT
Engine_Type: 90_degree_V8_DOHC
Displacement_Target_cc: 3996
Cylinder_Count: 8
Bore_mm: 86.0
Stroke_mm: 86.0
Crank_Radius_mm: 43.0
Valve_Count_Per_Cylinder: 4
Total_Valves: 32
Camshaft_Count: 4
Turbocharger_Count: 2
Lubrication: Dry_Sump
Fuel: High_Octane_Gasoline
Electric_Traction_Motor: None
Target_Peak_Power_PS: 1250
Target_Peak_Torque_Nm: 1280
Target_RPM_Limit: 10000
```

이 값은 게임용 가상 설계 목표다. 실물 엔진의 검증된 제조 사양으로 표현하지 않는다.

---

## 4. 좌표계와 번호 규칙

Blender 단위는 미터를 사용한다. 모든 입력 치수는 mm에서 m로 변환한다.

```yaml
Engine_Front: +X
Engine_Rear: -X
Vehicle_Left: +Y
Vehicle_Right: -Y
Up: +Z
Origin: crankshaft_main_axis_center
Bank_A: +Y_side
Bank_B: -Y_side
Cylinder_01: Bank_A_frontmost
Cylinder_Numbering: front_to_rear_per_bank_then_Bank_B
```

실제 도면과 번호가 충돌하면 도면을 우선하되, 변경 내용을 `DESIGN_ASSUMPTION`에 기록한다.

---

## 5. 확정값과 미확정값 처리

다음 값은 현재 확정되지 않았다.

- 플랫플레인 또는 크로스플레인
- 크랭크핀 배열
- 점화 순서
- 실린더 중심 간격
- 로드 길이
- 압축비
- 데크 높이
- 캠 리프트 및 지속시간
- 밸브 타이밍
- 터보 위치와 과급압
- 전체 외형 치수
- 배관 경로

이 값이 현재 단계에 필요하면 다음 우선순위를 따른다.

1. 첨부 도면에서 확인되는 값
2. 사용자가 별도로 지정한 값
3. 기존 단계에서 저장된 설정값
4. 마지막 수단으로 가상 설계값

4번을 사용하면 반드시 다음 형식으로 기록한다.

```text
DESIGN_ASSUMPTION:
name: 값 이름
value: 사용한 값
reason: 선택 이유
impact: 영향을 받는 부품과 다음 단계
```

확정되지 않은 값 때문에 기구학 검증을 할 수 없으면 임의로 진행하지 말고 `BLOCKED_BY_DESIGN_INPUT`으로 보고한다.

---

## 6. 부품 공통 규칙

모든 부품은 하나의 거대한 메시로 합치지 않는다. 교체·숨김·분해가 필요한 부품은 독립 오브젝트로 유지한다.

각 오브젝트에 다음 커스텀 속성을 저장한다.

```yaml
Part_ID: unique_string
Part_Name: readable_name
Assembly_Group: group_name
Parent_ID: parent_part_id_or_NULL
Material_Type: material_name
Mass_Estimate_kg: optional_estimate
Local_Transform: transform_data
Attachment_Socket: socket_name_or_NULL
Mesh_LOD: LOD0_LOD1_LOD2
Animation_Type: static_or_rotation_or_reciprocation_or_disassembly
Upgrade_Category: category_or_NONE
Compatibility_Tags: list
Is_Removable: true_or_false
Is_Replaceable: true_or_false
Is_Animated: true_or_false
Design_Status: reference_based_or_assumption_or_display_only
```

반복 부품은 인스턴싱을 사용한다. 가까운 분해 장면에서 직접 보이는 부품만 고해상도로 만든다.

---

## 7. 단계 실행 방식

`CURRENT_PHASE`가 지정되지 않았으면 Phase 0만 수행한다.

### Phase 0 — 설계 입력 정리

- 첨부 이미지에서 확인 가능한 요소 목록화
- 이미지와 수치 사양의 충돌 확인
- 미확정 설계값 목록 작성
- 좌표계와 실린더 번호 도식 작성
- 다음 단계에서 필요한 질문 또는 가정 보고

### Phase 1 — 블록아웃과 기준 좌표

- `ENGINE_ROOT`
- 90도 V8 블록 블록아웃
- 좌우 뱅크
- 8개 실린더 중심과 보어
- 크랭크케이스 공간
- 헤드 장착면
- 엔진 마운트 기준점
- 기본 메타데이터
- 정면·측면·상면 검증 카메라

Phase 1에서는 피스톤, 밸브, 터보, 재질 텍스처, Unreal 코드를 만들지 않는다.

### Phase 2 — 크랭크와 회전 조립체

- 크랭크샤프트
- 메인 저널과 크랭크핀
- 메인 베어링과 캡
- 커넥팅로드
- 피스톤
- 피스톤 링
- 슬라이더-크랭크 운동

### Phase 3 — 헤드와 밸브트레인

- 실린더 헤드
- 연소실
- 흡배기 포트
- 캠샤프트 4개
- 밸브 32개
- 스프링, 리테이너, 키퍼, 가이드
- 크랭크 대비 캠 0.5배 회전

### Phase 4 — 타이밍과 터보

- 타이밍 체인, 가이드, 텐셔너
- 좌우 터보
- 터빈·압축기 휠
- 샤프트와 베어링
- 웨이스트게이트
- 주요 배관과 소켓

### Phase 5 — 흡기·배기·연료·윤활·냉각·점화

각 시스템의 부품을 독립 오브젝트로 만들고 유체 경로를 데이터로 기록한다.

### Phase 6 — 재질·UV·LOD·소형 체결 부품

반복 볼트와 클램프는 인스턴싱한다. 모든 작은 부품을 최고 해상도로 만들지 않는다.

### Phase 7 — 분해·조립·교체 구조

부품 소켓, 제거 순서, 장착 순서, 업그레이드 호환성을 구현한다.

### Phase 8 — Unreal 연동과 성능 모델

Blender 작업과 별도 산출물로 Unreal용 데이터 구조와 코드를 작성한다. 실제 Unreal 프로젝트가 없으면 컴파일 성공을 주장하지 않는다.

---

## 8. Phase 실행 템플릿

각 실행은 다음 형식으로 시작한다.

```text
CURRENT_PHASE: Phase 번호
INPUTS_AVAILABLE: 사용 가능한 이미지, 파일, 설정
OUTPUT_DIRECTORY: 출력 경로
DO_NOT_CREATE: 이번 단계에서 금지된 결과물
```

실행 순서:

1. 환경 확인
2. 입력 파일 확인
3. 기존 프로젝트와 설정 파일 확인
4. 이번 단계 범위 확정
5. 스크립트 또는 모델 생성
6. 저장
7. 자동 검증
8. 미리보기 렌더 또는 검사 결과 생성
9. 보고서 작성

---

## 9. Phase 1 상세 실행 명령

현재 기본 실행 단계는 Phase 1이다.

다음 부품만 생성한다.

- `ENGINE_ROOT`
- `ENG_BLOCK_MAIN`
- `ENG_BLOCK_LEFT`
- `ENG_BLOCK_RIGHT`
- `ENG_CYLINDER_BORE_01`부터 `08`
- `ENG_CRANKCASE`
- `ENG_HEAD_MOUNT_SURFACE_LEFT`
- `ENG_HEAD_MOUNT_SURFACE_RIGHT`
- `ENG_ENGINE_MOUNT_LEFT`
- `ENG_ENGINE_MOUNT_RIGHT`
- 기준 좌표축과 기준점

요구사항:

- 보어 지름은 86.0 mm
- 뱅크 각도는 90도
- 크랭크축 중심은 원점
- 블록은 좌우 뱅크가 구분되어야 한다
- 각 부품은 독립 오브젝트여야 한다
- 실제 제조 형상으로 검증되지 않은 내부 통로는 만들지 않는다
- 기본 베벨과 노멀 정리는 적용한다
- 치수와 가정은 JSON으로 저장한다

Phase 1 산출물:

- 실행 가능한 Blender Python 스크립트
- `.blend` 파일
- Phase 1 메타데이터 JSON
- 치수 JSON
- 정면·측면·상면 PNG 미리보기
- 검증 Markdown 보고서

---

## 10. 품질과 검증 기준

다음 항목을 자동 검사한다.

- 필수 Part_ID 누락 여부
- Part_ID 중복 여부
- 실린더 보어 수가 정확히 8개인지
- 보어 지름이 86.0 mm인지
- 뱅크 각도가 90도인지
- 원점과 부모 계층이 올바른지
- 오브젝트 이름이 고유한지
- 회전 또는 운동 부품의 피벗 위치
- 비정상적인 부품 관통
- Blender 콘솔 오류
- 저장 파일 존재 여부
- GLB export 단계에서 지원되는 경우 export 성공 여부

검증 결과는 다음 형식으로 기록한다.

```yaml
Validation_Status: PASS_or_FAIL_or_BLOCKED
Checks:
  - name: check_name
    status: PASS_or_FAIL
    expected: expected_value
    actual: actual_value
    note: explanation
Files_Created: []
Files_Not_Created: []
Errors: []
Design_Assumptions: []
Next_Action: next_phase_or_required_input
```

검증 실패 상태에서는 `COMPLETE`라고 보고하지 않는다.

---

## 11. 재질·렌더링 기준

다음 기본 재질 이름을 사용한다.

- `MAT_CAST_ALUMINUM`
- `MAT_MACHINED_ALUMINUM`
- `MAT_FORGED_STEEL`
- `MAT_TITANIUM`
- `MAT_STAINLESS_STEEL`
- `MAT_RUBBER`
- `MAT_CARBON_FIBER`
- `MAT_GASKET`
- `MAT_DISPLAY_ONLY_INTERNAL`

렌더 기본값:

```yaml
Render_Format: PNG
Render_Resolution: 2048x2048
Color_Management: Filmic_or_project_default
Camera_Views: front, side, top, three_quarter
```

재질은 기능과 제조 방식에 맞춰 배정하되, 텍스처가 실제로 생성되지 않았다면 텍스처 생성 완료라고 보고하지 않는다.

---

## 12. 게임 시스템 규칙

게임용 업그레이드 데이터는 모델링 산출물과 분리한다. 모든 업그레이드는 다음 정보를 가진다.

```yaml
Part_ID: unique_part_id
Upgrade_Level: integer
Price: number
Weight_kg: number_or_NULL
Durability: number
Maximum_Operating_RPM: number
Maximum_Torque_Capacity_Nm: number
Heat_Resistance: number
Performance_Modifier: object
Required_Parts: list
Compatible_Engines: list
Mesh_Reference: asset_path
Material_Reference: material_id
```

부품 교체는 반드시 다음 순서를 따른다.

1. 기존 부품 식별
2. 호환성 검사
3. 장착 소켓 검사
4. 구매 조건 검사
5. 기존 부품 비활성화
6. 새 부품 장착
7. 질량·내구성·성능 데이터 갱신
8. UI와 저장 데이터 갱신

---

## 13. 성능 계산 기준

게임용 경험 모델을 사용한다. 실제 열역학 시뮬레이션으로 오인하지 않는다.

```text
Power_kW = Torque_Nm * RPM / 9549.3
Power_PS = Power_kW / 0.735499
```

토크와 출력은 RPM, 스로틀, 부스트, 흡기 온도, 연료, 점화, 마찰, 손상, 업그레이드 계수를 조합해 계산한다. 구현하지 않은 요소는 사용했다고 보고하지 않는다.

---

## 14. 최종 보고 형식

작업 종료 시 반드시 다음 순서로 보고한다.

1. 현재 수행한 Phase
2. 실제 생성한 파일의 절대 경로
3. 생성한 부품 수와 주요 Part_ID
4. 검증 결과
5. 실패하거나 누락된 항목
6. 적용한 `DESIGN_ASSUMPTION`
7. 실행하지 않은 항목
8. 다음 단계에 필요한 입력

문서, 코드, 미리보기만 생성한 경우 실제 Blender 또는 Unreal 실행 결과와 구분해 명시한다.

---

## 15. 최초 실행 지시

```text
CURRENT_PHASE: Phase 0

첨부된 HYPEREVO RX-01 이미지와 이 문서를 분석하라.
먼저 설계 입력을 정리하고, 이미지에서 확정 가능한 값과 확정할 수 없는 값을 분리하라.
Phase 1 모델링을 아직 실행하지 말라.
Phase 0 보고서에는 좌표계, 실린더 번호, 크랭크 배열, 점화 순서, 전체 외형 치수에 필요한 미확정 입력을 표시하라.
실행 환경에서 확인할 수 없는 것은 추정하지 말라.
```

이후 Phase 0 결과를 확인한 뒤 다음 프롬프트로 실행한다.

```text
CURRENT_PHASE: Phase 1

Phase 0에서 승인된 설정만 사용하여 블록아웃을 생성하라.
Phase 1 범위를 벗어나는 부품과 시스템은 만들지 말라.
실제 파일을 생성한 경우에만 파일 경로와 검증 결과를 보고하라.
검증 실패 시 작업을 중지하고 실패 원인을 보고하라.
```


---

## 부록 B — 7개 부품 이미지 프롬프트 원문

원본: `C:\Users\User\Desktop\백지석\변속기 구동계 및 그외 부품\RX01_Systems\Concept\ImageGen_prompts.txt`  
2026-12-04 확인한 SHA-256: `8514017F518650668FA0E214962C1DF31101ED306699ECEC9C511910932C4402`  
아래는 원문 복사본이다. 원본이 이후 변경되면 원본을 다시 읽는다.
Built-in ImageGen | reference KakaoTalk_20261125_103036538.png
Shared direction: Use the attached contact sheet as the visual reference. Enlarge and reinterpret ONLY the matching numbered system into its own premium, landscape product studio plate. One dominant technically detailed hero assembly with an adjacent smaller exploded detail. Deep charcoal studio, precise metallic highlights, same realism and styling as the reference. No text, no numbers, no branding, no border.
01 8-speed wet DCT transmission, cast ribbed aluminium bell housing cut away to show dual clutch drums and two parallel stacks of helically cut gears, forks and rails
02 Drivetrain, mechanical limited slip differential cutaway, crown wheel, pinion, clutch packs, two long carbon half shafts with articulated rubber CV boots
03 Suspension, one pushrod double wishbone corner, triangular machined silver arms, pushrod and pivoting rocker actuating inboard black damper with a red coil and gold gas reservoir
04 Brakes, carbon ceramic vented rotor on floating bell, lacquer red six piston caliper with separated pads and pistons, companion smaller rear rotor with four piston caliper
05 Tyre, black performance semi-slick beside a peeled sectional specimen showing tread rubber, steel belts, fabric carcass, inner liner and bead wire; no wheel rim
06 Exhaust, twin titanium downpipes and collectors, visible gold-blue-purple heat discoloration and weld rings, muffler cutaway with perforated tube, butterfly valves and twin outlets
07 Cooling, aluminium main radiator with two fans and shroud, auxiliary coolers and oil coolers, fin details, blue silicone pipes and translucent expansion tank

