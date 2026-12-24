## s577~s580 (2026-12-24 저녁)
- s577 프로필 고화질 얼굴: 같은 3D 모델로 얼굴만 크게 다시 찍은 시트(assets/chars3d/face/<id>.webp · <id>_e1~e4.webp, 칸 256px). 표정 칸은 걷기 칸과 같은 자세라 어긋남 없음. FaceLife.peek 로 곧 쓸 표정 칸만 미리 읽는다. 없으면 예전 방식. 빌드 1180 출시.
- s578 실시간소통을 돌아다니는 친구(FriendWalker)도 길동무 패밀리에서 꾸민 옷(SceneCore.WEAR_HOOK)을 입는다.
- s579 홈으로 나온 친구: 무대 AI 대신 FriendWalker 와 같은 걸음으로 홈 화면 전체를 걷고 쉰다(SceneCore.bareWalk · bareCalm · bareDepth). 잡기 · 놓기 연출은 무대가 맡고 끝나면 다시 걷는다. 상자 안에 있는데 outId 가 남아 고른 친구가 아무 데도 안 보이던 버그 → S_IN 에서 popIn 으로 되돌림.
- s580 커뮤니티 '길동무영상' 칩(뉴스와 설정 사이, 앱이 f.vid 를 보낼 때만): 앱 VideoPane 이 본문 위를 덮고 채널 RSS(UCVrbCOm6ejmyWve4Wqn346g) 최신 영상을 위아래로 넘기며 유튜브 공식 플레이어(WebView 한 장, VideoPane 만 예외)로 재생. [유튜브에서 보기] 버튼.
