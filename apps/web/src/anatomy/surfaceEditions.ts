// These pairs preserve the original topology and timing. Their motion
// buffers have distinct identities. Never treat them as archive aliases.
export const calfSurfaces = [
  {
    manifest: '9aea1e0ac9a753cefd550655a8a95e0a184609812b592aecfa33323c17742709',
    clip: 'calf-stand-33ed3be5b97abd76a4f62c648e0169e6a68c87d8e72504ffbb06ccdeb4a33d61',
  },
  {
    manifest: '0e93454514653cb3f11ed32236ada687ee0d3fa4118c0190ce74f5e291fb69b4',
    clip: 'calf-sit-73867e07fcb2daf8ee70a4293b461ba933b19f79f1b979a9b36ea93b22c197f6',
  },
] as const;

export const elbowSurfaces = [
  {
    manifest: '40f26b5809345d3f41517e3fc2fd9d132d2c87f9fd88054ec91f3082c2adf938',
    clip: 'elbow-palm-577af6d8b852f58cc47c406a1f0c727e3e7707cf9128eb76577ebd0a6fc790f3',
  },
  {
    manifest: '5bfbf26759cc17b0af7b2ffbae07c86e6163091ebd4823d394e22af29e41b750',
    clip: 'elbow-thumb-4ecc68e773c9a00235f94a4bc891524e3878efaa49ea65cd7c978ef7f613f333',
  },
] as const;

export const squatSurfaces = [
  {
    manifest: '725774dcb11658e6d3d4ec19082d6ba11c54688505ab5ed8f5e9893765037014',
  },
  {
    manifest: 'a2d4c60637bd5dbe6d080e22726347ed7b2d29a23c942dcf8ed387cb28735895',
  },
] as const;

export const wristSurfaces = [
  {
    manifest: '483a24ac45a9f2d2ec29e41156bc21d1a321b11b6b0bea8d5637535d58da58a8',
    clip: 'wrist-flexion-7b8a390b9ed206e0c4d39b6c5fee6cf3dba0ff52149eff7d5f9239abae1b6c12',
  },
  {
    manifest: '155c209836f2cc18caa34d4681812556eb40b996d3350e5cf1ec9d91c580df68',
    clip: 'wrist-extension-f8f96b41463ad997a61bc71626550209ea894636749b72ed3c02a6f1460c62dd',
  },
] as const;

export const deviationSurfaces = [
  {
    manifest: '0387b627d5d1b73afa543a8cef05ae20231d24dffd1a721865b877b03d3cca47',
  },
  {
    manifest: '125904b3e68908e0377b591c7ef22fba7a0aa6eecb322cbc9e10f39edf3b2df0',
  },
] as const;

// The elbow keeps its rig. The squat has new attachment vertices and
// retains the two comparison views at the same frame boundaries.
export const tricepsSurfaces = [
  {
    manifest: '3a13fdcd4bd8162a5e7252cf15ffc8050891a7b41635c4e5d69573b905e23874',
    clip: 'elbow-palm-a406cea2c389ef245d6e0194a7d66f43ee7e758597d485e1aead97d9ac25ca89',
  },
  {
    manifest: 'fbdd1ecaf3ad1c91658f6f5a7b3deba92ac69239259d60bd1362331eafc996a5',
    clip: 'elbow-thumb-1d2290a115836cc41e28d6f315ab36e6a57b5e4803ae14dd1de1cd3830a677dc',
  },
] as const;

export const squatContact = [
  {
    manifest: '940e3c50cadbd4e853b0b5de51a530e468f8ed0ac5e07bf7be242001d872fcc5',
  },
  {
    manifest: '1cdfd8591879844839e8c7f0d0f84a67fd599edbf2d670b4594696af0ebc1ff1',
  },
] as const;

export const precisionSurfaces = [
  {
    manifest: '2de17c7ffb46435eb5c49e5c487fc32e0b2c92a574402133c2aaf3544eeb7e54',
    clip: 'elbow-palm-a3fd305657c9fe35e443f4413822609d30bf167920c2180a455ca4ab2c9d8f7d',
  },
  {
    manifest: 'a52b147ac8143bcce0e42a130e6cffd4f4087796c8c4195e1deb1917226677b6',
    clip: 'elbow-thumb-e24ce04b2270c523e6f7aaaa833bd76869dc6b24ee3eb5c853700becbe05ceb5',
  },
] as const;
