# 해부 자산

[English](../en/anatomy-assets.md) · [Movement Anatomy Lab](../../README.md)

기본 설치에는 전신 지도와 오른쪽 하지 상세 모형이 포함됩니다. 이미 변환된 파일을 사용하므로 앱을 실행할 때 원본을 내려받거나 다시 만들 필요가 없습니다.

## 출처와 권리

BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.

- [공식 archive와 파일 설명](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/README.html)
- [공식 이용조건](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)
- [OBJ에 남은 과거 라이선스 헤더에 관한 공급자 정정 안내](https://dbarchive.biosciencedbc.jp/update_histories/181)
- [형상·버전의 품질과 한계 안내](https://lifesciencedb.jp/bp3d/info_en/index.html)

공식 archive의 2025-02-27 이용조건 갱신과 2013년 데이터 Release 4.0은 서로 다른 날짜입니다. 일부 원본 OBJ의 과거 라이선스 헤더는 공급자가 2026-11-26 공지에서 CC BY 4.0으로 정정했습니다. 위 표시와 라이선스 링크를 재배포물에도 유지하고 변경 내용을 표시하세요. 이 자산의 라이선스는 프로젝트 자체 코드의 라이선스를 지정하지 않습니다.

## 전신 지도와 운동

[BodyParts3D](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/desc.html), © The Database Center for Life Science licensed under [CC Attribution 4.0 International](https://creativecommons.org/licenses/by/4.0/). 4.0 축소 원본에서 기본 표면 269개와 추가 근육 표면 94개, 척추사이원반 13개를 선별하고 좌표계와 형식을 변환했습니다. 등뼈 T5–T6부터 T9–T10 사이의 원반 5개는 원본의 자체 교차를 피하기 위해 인접한 뼈의 표면에 맞춰 폭과 윤곽을 단순화했습니다. 자쪽손목굽힘근은 오른쪽 두 갈래의 윤곽과 부착부를 보정한 표면(`scripts/assets`)을 사용하며 왼쪽은 대칭으로 표시합니다. 콩알뼈 너머의 인대는 생략했습니다. 오른쪽 목빗근에 섞인 반대편 삼각형 20개를 제외했습니다.

`body.glb`에는 기본 표면 269개, `body-extra.glb`에는 근육과 원반 표면 107개가 있습니다. 추가 파일을 불러오지 못하면 기본 지도만 사용할 수 있습니다. 표면 수는 서로 다른 근육이나 뼈의 개수와 일치하지 않습니다.

[전신 운동](anatomy-authoring.md#전신-3d-운동-추가)은 같은 지도 표면의 자세와 모양을 브라우저에서 바꿉니다. 철봉 운동은 [광배근 근사 표면](../../apps/web/src/anatomy/fullBody/latissimus.ts)을 추가합니다. 이 표면은 지도 파일에 없습니다. 철봉 운동의 [큰원근](../../apps/web/src/anatomy/fullBody/teresMajor.ts)은 원래 표면의 부피를 참고하고 어깨뼈와 위팔뼈에 양 끝을 맞춰 다시 구성합니다. 전신 지도와 다른 운동의 원본 파일은 유지됩니다. 바벨과 벤치, 철봉도 운동 화면에서 생성합니다.

## 오른쪽 하지 상세 모형

`apps/web/public/anatomy`는 BodyParts3D Release 4.0의 오른쪽 하지 정적 표면 34개를 포함합니다. 뼈 30개, 비복근 두 갈래, 가자미근과 아킬레스건입니다. 관절 리그·스킨 가중치·부착영역·운동 클립은 원본에 포함되어 있지 않습니다. 정적 자산 확보가 운동 애니메이션의 완성을 뜻하지 않습니다.

## 웹 변환

원본은 공급자가 이미 99% polygon reduction으로 배포한 OBJ입니다. 고해상도 형상이나 복원된 세부 구조가 아닙니다. 변환기는 선택한 34개의 좌표·삼각형·방향을 그대로 JSON에 기록하고 원본 법선은 제외합니다. 뷰어는 표시용 법선과 색상을 추가합니다. 원본 OBJ의 `Bounds(mm)` 선언에 따라 단위는 mm이며, 저장 좌표는 Z-up입니다.

`manifest.json`에는 원본 archive·명칭표·개별 OBJ·배포 파일의 SHA256, 구조 ID, 한영명, 버전, 출처, 권리와 변환 내역이 있습니다. 배포 mesh에는 `positions`와 `indices`가 있습니다. 전체는 22,702개 정점과 36,330개 삼각형입니다. 원본 권리와 형상 검수는 별개의 문제입니다.

피부, 발바닥 연조직, 관절 연골, 인대, 신경, 혈관, 반대쪽 다리와 전신 지지 조건은 이 묶음에 없습니다. 근활성도·힘·개인별 움직임을 계산하거나 의학적 정확성·학습 효과를 보증하지 않습니다.

## 뒤꿈치 들기 시작 자세

`calf-start.bin`은 위 표면에서 뼈와 근육 사이 간격과 힘줄 연결부를 조정한 파생 모델입니다. 부착 위치를 정할 때 [Z-Anatomy 기여자](https://www.z-anatomy.com/)의 주석([CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/))을 참고했습니다. 두 자세의 참고 그림도 이 모델로 만들었습니다. 위치와 모양은 설명용 근사치입니다.

각 구조에는 서기·앉기 첫 프레임의 좌표 두 벌과 공통 삼각형 목록 한 벌이 있습니다. 자세별로 정점 22,667개와 삼각형 36,350개입니다. `apps/web/src/anatomy/calfReference.json`에 두 운동의 판본과 구조 순서, 목록과 좌표 파일의 무결성 정보가 있습니다.

일반 실행에는 재생성이 필요 없습니다. 기존 OBJ 변환만으로는 운동 자세를 만들 수 없습니다. 아래 명령에는 별도로 준비한 두 판본의 디렉터리(각각 `manifest.json`, `mesh.json`, `motion.bin`)와 Python 3.10 이상이 필요합니다. 운동 파일은 기본 배포에 포함되지 않습니다.

```sh
python3 scripts/build-calf-reference.py /path/to/standing /path/to/seated
```

## 재생성

Python 표준 라이브러리만 사용합니다. 공식 archive의 아래 파일을 로컬 디렉터리에 내려받은 뒤 실행하세요. 원본 ZIP은 약 136MB입니다.

- `isa_BP3D_4.0_obj_99.zip`
- `isa_parts_list_e.txt`
- `isa_element_parts.txt`

아래 명령은 저장소 루트에서 실행합니다. 전신 지도와 오른쪽 하지를 각각 별도 경로에 출력합니다. 테스트는 [Python 설치](anatomy-guide.md#python) 후 실행하며 저장소에 포함된 자산을 검사합니다.

```sh
python3 scripts/build-body-atlas.py --source-dir .local/asset-research --output .local/asset-research/body.glb
python3 scripts/build-body-atlas.py --source-dir .local/asset-research --additional --output .local/asset-research/body-extra.glb
python3 scripts/build-anatomy-assets.py --source-dir .local/asset-research --output-dir .local/asset-research/leg
.venv/bin/python -m pytest tests/test_anatomy_assets.py
```

전신 변환기의 `--output`은 파일 경로, 하지 변환기의 `--output-dir`은 디렉터리 경로입니다. 변환기는 고정한 원본 hash나 명칭 대응이 달라지면 중단합니다. `LATEST`가 바뀌었을 때 새 자료를 기존 버전으로 조용히 대체하지 않습니다. 새 자산은 출처·변경 사항을 검토하고 별도의 버전으로 관리해야 합니다.
