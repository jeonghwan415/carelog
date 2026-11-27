# 케어로그 서버 버전 (OpenRouter · ElevenLabs)

시바견 로기와 함께하는 돌봄 기록 앱 **케어로그**의 서버 버전입니다.
AI 정리는 **OpenRouter**, 로기 목소리는 **ElevenLabs**로 동작합니다.

## 안전 설계 한눈에 보기

| 장치 | 내용 |
| --- | --- |
| API 키 | 서버 환경변수에만 있어요. 브라우저로 보내지 않아요. |
| 접속 코드 | `ACCESS_CODE`가 맞아야 AI·음성 API가 열려요. 접속 주소마다 10분에 8번, 서버 전체로 10분에 60번까지만 시도할 수 있어요. 주소는 Railway 프록시가 붙인 값만 믿어요(`TRUST_PROXY`). |
| 기록 저장 | 서버는 아무것도 저장하지 않아요. 기록은 각 기기에 PIN으로 암호화(AES-256)돼 있어요. |
| 가명 처리 | 화면에서 실명을 "대상자A"로 바꾸고, 서버가 전화·주민번호·이메일·주소를 한 번 더 지워요. |
| AI 제공자 | OpenRouter 요청에 `provider.data_collection: "deny"`를 넣어, 데이터를 수집하는 제공자는 쓰지 않아요. |
| 음성 | 개인정보 패턴이 들어 있는 문장은 서버가 읽지 않고 거절해요. 이름은 가린 채로 읽어요. |
| 로그 | 요청 내용은 로그에 남기지 않아요. 경로와 오류 코드만 남겨요. |
| 보안 헤더 | CSP, X-Frame-Options, HSTS, nosniff 적용. 쿠키는 HttpOnly·Secure·SameSite=Strict. |

## Railway에 올리는 법

1. 이 폴더(`server`)를 GitHub 저장소에 올리고, Railway에서 **New Project → Deploy from GitHub repo**를 고릅니다.
2. Railway의 **Variables** 탭에 아래 값을 **직접** 넣습니다. 키는 채팅이나 코드에 붙여 넣지 마세요.
   - `ACCESS_CODE`: 기관에서 쓸 접속 코드 (추측하기 어렵게)
   - `SESSION_SECRET`: 아무렇게나 긴 문자열 (예: 비밀번호 생성기로 40자)
   - `OPENROUTER_API_KEY`: OpenRouter 키
   - `OPENROUTER_MODEL`: OpenRouter 모델 이름 (OpenRouter 모델 목록에서 확인)
   - `ELEVENLABS_API_KEY`: ElevenLabs 키
   - `ELEVENLABS_VOICE_ID`: 로기로 쓸 목소리 ID (ElevenLabs Voices에서 복사)
3. Railway가 `npm start`로 자동 실행합니다. 따로 설치할 패키지가 없어요 (Node 18 이상).
4. **Settings → Networking → Generate Domain**으로 주소를 만들고 들어가서 접속 코드를 넣으면 됩니다.

## 키 없이 먼저 시험해 보기

```bash
npm run mock   # 접속 코드 test1234, 모의 AI·음성으로 실행 → http://localhost:3000
```

## 꼭 확인할 것

- OpenRouter 계정의 개인정보 설정에서 **프롬프트 학습·로깅 허용이 꺼져 있는지** 확인하세요.
- ElevenLabs 계정에서 **기록 보관 설정**(History)을 확인하고, 필요 없으면 끄세요.
- 실제 이용자 정보를 넣기 전에 기관의 개인정보 책임자와 검토하세요. 지금 들어 있는 데이터는 모두 가상입니다.
