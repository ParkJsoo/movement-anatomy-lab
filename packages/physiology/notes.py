"""Original educational notes; no article text, images or measured data bundled."""

MODEL_ASSUMPTIONS = [
    "교육용 가상 1차 모형입니다. 개인의 실제 VO2max·체력·에너지 비율을 추정하지 않습니다.",
    "시간은 s, VO2는 L/min, 가상 부하는 무차원입니다. 부하는 속도·와트·%VO2max가 아닙니다.",
    "목표 q=b+A×u, 초기 상태 y(0)=q(0)이며 구간별 정확해로 계산합니다.",
    "상승 tau_on과 하강 tau_off는 별도 설계값이며 체력 점수가 아닙니다.",
    "Phase I, 시간 지연, slow component, 강도 영역 전환과 조직별 기전을 생략합니다.",
    "폐 산소섭취와 근육 산소소비를 동일시하지 않으며 회복 곡선으로 EPOC나 회복 완료를 판정하지 않습니다.",
    "수학적 계산 검증은 실제 인체 예측력이나 학습 효과 검증이 아닙니다.",
]
SOURCES = [
    {
        "id": "S1",
        "title": "McNulty & Robergs (2017), VO2 Onset Kinetics",
        "url": "https://doi.org/10.3389/fphys.2017.00740",
        "accessed": "2026-12-11",
        "rights": "CC BY; 개념 참고. 원문 그림·표·데이터 미포함.",
    },
    {
        "id": "S2",
        "title": "On- and off-transient kinetics of pulmonary oxygen uptake (2001), PMID 11410644",
        "url": "https://pubmed.ncbi.nlm.nih.gov/11410644/",
        "accessed": "2026-12-11",
        "rights": "서지·초록 수준 참고, 전문 재사용 권리 미확인. 원문 미포함.",
    },
]
