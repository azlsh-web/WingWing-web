import type { ChapterSources } from './chapterData';

// 뼈대의 항목 키 → 그림 키와 문제 참조. hash: 값은 core/hash의 quizHash와 같은 값.
// web: 9장 웹과제, review: 9장 연습반, textbook: 장말 교재 연습문제.
// textbook:13:03은 강의노트에서 시험 제외로 표시한 뇌교 문항 원본 참조.
// 백업에서 확인한 운영 UUID도 연결한다.

export const ch9Sources = {
  a01: {
    quizIds: [
      'hash:9307e54e', 'hash:7b9c66c6', 'hash:42f9ef20', 'hash:6ff6eeac', 'hash:2ef40999', 'hash:bbe19c20',
      'hash:7b6be8ac', 'hash:e157832e',
    ],
  },
  a02: {
    quizIds: [
      'hash:6df631dc', 'hash:211c7c92', 'hash:1083239e', 'hash:49fe978c', 'hash:29c0757b', 'hash:bbe19c20',
      'hash:7b6be8ac', 'hash:e157832e',
    ],
  },
  a03: {
    quizIds: [
      'hash:3619ece5', 'hash:ed0bbf13', 'hash:797f7117', 'hash:9d137eea', 'hash:9fcde42f', 'hash:539b8a68',
      'hash:22fde8c9',
      'web:9:05',
    ],
  },
  a04: {
    figures: ['bio-9-01'],
    quizIds: [
      'hash:94f445ac', 'hash:6e70da0c', 'hash:f0d0f544', 'hash:9d137eea', 'hash:4b6ec47d', 'hash:f3d70dad',
      'web:9:05',
    ],
  },
  a05: {
    quizIds: [
      'hash:907a71cd', 'hash:5c94fcfd', 'hash:f44b0dcc', 'hash:d56d7ff6', 'hash:9dc568bb', 'hash:bbe19c20',
      'hash:7b6be8ac', 'hash:e157832e',
    ],
  },
  b01: {
    quizIds: [
      'hash:f7a67da5', 'hash:6bb50176', 'hash:1f307f3c', 'hash:155d735c', 'hash:18521379', 'hash:26168ab5',
      'hash:c1a73fd3', 'hash:5a073760',
    ],
  },
  b02: {
    figures: ['bio-9-02'],
    quizIds: [
      'hash:e896d1f1', 'hash:4075dec2', 'hash:a6b4e263', 'hash:c79aa802', 'hash:8ff70f1e', 'hash:26168ab5',
      'hash:c1a73fd3', 'hash:5a073760',
    ],
  },
  b03: {
    quizIds: [
      'hash:08df1f3c', 'hash:1c0d5ffe', 'hash:22cf5453', 'hash:608f7f2b', 'hash:955fc010', 'hash:26168ab5',
      'hash:c1a73fd3', 'hash:5a073760',
    ],
  },
  b04: {
    quizIds: [
      'hash:ad4f2cbd', 'hash:7cd26eaf', 'hash:074d9fa8', 'hash:63013289', 'hash:e5a631a0', 'hash:a2d2b23e',
      'review:9:01',
    ],
  },
  b05: {
    quizIds: [
      'hash:6e0e1770', 'hash:03904cea', 'hash:b6d6b1c1', 'hash:c4a571de', 'hash:08183916', 'hash:8390edf3',
      'hash:dda6617c', 'hash:1fdc8b66', 'hash:35d0d64b',
      '05eb0947-c844-400f-8e02-b2933149c750',
    ],
  },
  b06: {
    quizIds: [
      'hash:fead42a2', 'hash:72b46862', 'hash:6e9ba99f', 'hash:f21595ee', 'hash:e8d40352', 'hash:8390edf3',
      'hash:c76b1b16', 'hash:1fdc8b66', 'hash:35d0d64b',
      '05eb0947-c844-400f-8e02-b2933149c750',
    ],
  },
  b07: {
    figures: ['bio-9-03'],
    quizIds: [
      'hash:03ccf2ac', 'hash:0d5de451', 'hash:3c099c1e', 'hash:11848237', 'hash:bc15b8b8', 'hash:8390edf3',
      'hash:1fdc8b66', 'hash:35d0d64b',
      '05eb0947-c844-400f-8e02-b2933149c750',
      'textbook:9:01',
    ],
  },
  c01: {
    quizIds: [
      'hash:f625bb82', 'hash:bcf6d20e', 'hash:8b357dc5', 'hash:0a0eaed2', 'hash:07c01d85', 'hash:1aae5df1',
      'hash:53ebbcc9', 'hash:4cbc4caa', 'hash:f62c5cb9', 'hash:e97c0c53',
      'web:9:02', 'web:9:09', 'review:9:02',
    ],
  },
  c02: {
    figures: ['bio-9-04'],
    quizIds: [
      'hash:4862bc8a', 'hash:7fa61875', 'hash:12f66469', 'hash:6d7d763e', 'hash:1ac2d47f', 'hash:96541565',
      'web:9:06',
    ],
  },
  c03: {
    quizIds: [
      'hash:151df77a', 'hash:51a59269', 'hash:62389b76', 'hash:6d7d763e', 'hash:8c9b4096', 'hash:43900a47',
      'web:9:06',
    ],
  },
  c04: {
    quizIds: [
      'hash:706026e6', 'hash:4529940f', 'hash:6fab4706', 'hash:6d7d763e', 'hash:0e4a9fcb', 'hash:d98ae136',
      'hash:bc9169d5',
    ],
  },
  c05: {
    figures: ['bio-9-05'],
    quizIds: [
      'hash:d833c395', 'hash:1513b1af', 'hash:15f223dc', 'hash:6d7d763e', 'hash:7ff4be7f', 'hash:1219a0be',
      'hash:4cbc4caa', 'hash:60611088', 'hash:f62c5cb9', 'hash:e97c0c53',
      'web:9:06',
    ],
  },
  c06: {
    quizIds: [
      'hash:aec9d8fb', 'hash:3deb86be', 'hash:f1e6d6d7', 'hash:384d1bd1', 'hash:f3ecbaf5', 'hash:4cbc4caa',
      'hash:f62c5cb9', 'hash:e97c0c53',
    ],
  },
  d01: {
    figures: ['bio-9-06'],
    quizIds: [
      'hash:7e83d3bb', 'hash:bb936af6', 'hash:fd73cdbf', 'hash:811fa372', 'hash:53c1aa25', 'hash:51bb3263',
      'hash:cfdc1cad', 'hash:643b1611',
    ],
  },
  d02: {
    figures: ['bio-9-07'],
    quizIds: [
      'hash:d14b5d9a', 'hash:8fec6e99', 'hash:f0e7b700', 'hash:0a0eaed2', 'hash:2a467f65', 'hash:27febcac',
      'hash:144732de',
      'web:9:09', 'review:9:02',
    ],
  },
  d03: {
    quizIds: [
      'hash:7361c366', 'hash:d9b14622', 'hash:617361c5', 'hash:6c9bafbd', 'hash:c97d759b', 'hash:621f4f82',
      'textbook:9:01',
    ],
  },
  d04: {
    quizIds: [
      'hash:7d23a8c1', 'hash:5909970d', 'hash:a8262480', 'hash:0a0eaed2', 'hash:664066f4', 'hash:2a0f2692',
      'hash:bb3c2907', 'hash:fed3e10f', 'hash:4e61bb68',
      '9a633f46-d3a9-4af0-8638-f12c0e83118a',
      'web:9:01', 'review:9:03',
    ],
  },
  e01: {
    figures: ['bio-9-08'],
    quizIds: [
      'hash:07030d35', 'hash:a308ad85', 'hash:a95c601f', 'hash:6c9bafbd', 'hash:40497564', 'hash:3883c196',
      'hash:51bb3263', 'hash:cfdc1cad', 'hash:643b1611',
      'web:9:01', 'textbook:9:01', 'review:9:04',
    ],
  },
  e02: {
    quizIds: [
      'hash:26245d7c', 'hash:5022a438', 'hash:4e8092b9', 'hash:b92eb6c9', 'hash:8f32a557', 'hash:51bb3263',
      'hash:1ba8378a', 'hash:cfdc1cad', 'hash:643b1611',
    ],
  },
  e03: {
    quizIds: [
      'hash:41321521', 'hash:61c76cea', 'hash:9265c04b', 'hash:83c4cde1', 'hash:2c5813cb', 'hash:c0dff033',
      'hash:7af0adc5', 'hash:815acf13',
    ],
  },
  e04: {
    quizIds: [
      'hash:0517fdf0', 'hash:b8287707', 'hash:927c5ba5', 'hash:faa078e4', 'hash:756f6d0b', 'hash:c0dff033',
      'hash:7af0adc5', 'hash:815acf13',
      'textbook:9:02',
    ],
  },
  f01: {
    quizIds: [
      'hash:efe47d0b', 'hash:c3f5f5ea', 'hash:64d88999', 'hash:bc3cf4db', 'hash:cc36057d', 'hash:c0dff033',
      'hash:7af0adc5', 'hash:815acf13',
      'review:9:03',
    ],
  },
  f02: {
    figures: ['bio-9-09'],
    quizIds: [
      'hash:9c03fb86', 'hash:198cbf17', 'hash:8ea0747e', 'hash:e5a3f07b', 'hash:f3491a47', 'hash:bb3c2907',
      'hash:fed3e10f', 'hash:4e61bb68',
      '86c03739-445e-4885-95f3-02614578dae8', '9a633f46-d3a9-4af0-8638-f12c0e83118a',
    ],
  },
  f03: {
    quizIds: [
      'hash:587b426a', 'hash:0ab244c2', 'hash:abafe7b4', 'hash:6768c21a', 'hash:3bee23cc', 'hash:bb3c2907',
      'hash:e0ee44a9', 'hash:fed3e10f', 'hash:4e61bb68',
      'ebb3c806-efee-4c88-a9be-48d36c4f961b', 'a4f0e681-98ff-4594-a9d0-ebd07040871e', '9a633f46-d3a9-4af0-8638-f12c0e83118a',
      'web:9:01',
    ],
  },
  g01: {
    quizIds: [
      'hash:1cc6ab64', 'hash:ad72b746', 'hash:cde154e2', 'hash:2a467f65', 'hash:c633c85e', 'hash:23594843',
      'hash:87cf871d', 'hash:35170ab2', 'hash:8fcc921e', 'hash:18e0f0d7',
      'web:9:08',
    ],
  },
  g02: {
    figures: ['bio-9-10'],
    quizIds: [
      'hash:f5e927fa', 'hash:eea37026', 'hash:18e52fdd', 'hash:afe5c6c7', 'hash:42a94bd2', 'hash:db364243',
      'hash:14be0601', 'hash:4ddc349d',
      'ec106390-49d4-4b15-9885-7c697bc265c7', '8a948cad-bf4a-4c9c-941d-1fd12f8724e1',
    ],
  },
  g03: {
    quizIds: [
      'hash:ba186269', 'hash:fea7f52c', 'hash:d2d52c8e', 'hash:2a467f65', 'hash:6202683d', 'hash:aa8f08a1',
      'web:9:08',
    ],
  },
  g04: {
    quizIds: [
      'hash:1f48ac0d', 'hash:a462af95', 'hash:494b7a7f', 'hash:47b85741', 'hash:688a65eb', 'hash:db364243',
      'hash:14be0601', 'hash:4ddc349d',
      '8a948cad-bf4a-4c9c-941d-1fd12f8724e1',
      'web:9:08',
    ],
  },
  g05: {
    quizIds: [
      'hash:05fa3a83', 'hash:a0e3a05d', 'hash:4d6de08a', 'hash:82fe3b47', 'hash:c18d4a55', 'hash:db364243',
      'hash:623354ff', 'hash:524275bb', 'hash:14be0601', 'hash:4ddc349d',
      '8a948cad-bf4a-4c9c-941d-1fd12f8724e1', 'fad1ae6e-6713-4192-a843-46fddf710733',
    ],
  },
  g06: {
    quizIds: [
      'hash:d8869809', 'hash:5a224468', 'hash:d3ee9410', 'hash:5e48f21f', 'hash:a5a46fb7', 'hash:87cf871d',
      'hash:36e21492', 'hash:8fcc921e', 'hash:18e0f0d7',
    ],
  },
  h01: {
    quizIds: [
      'hash:bbadd947', 'hash:0eb6150a', 'hash:ceb364be', 'hash:5a60c734', 'hash:62800602', 'hash:476d3785',
      'web:9:13', 'textbook:9:03', 'review:9:03',
    ],
  },
  h02: {
    quizIds: [
      'hash:b50446cc', 'hash:c9524e56', 'hash:a99fc85a', 'hash:5a60c734', 'hash:8aaf4032', 'hash:07202a3a',
      'web:9:13', 'textbook:9:03',
    ],
  },
  h03: {
    quizIds: [
      'hash:96091653', 'hash:10fc224a', 'hash:51490608', 'hash:da108fbf', 'hash:3e498245', 'hash:87cf871d',
      'hash:8fcc921e', 'hash:18e0f0d7',
      'web:9:13',
    ],
  },
  h04: {
    figures: ['bio-9-11'],
    quizIds: [
      'hash:e5d8f348', 'hash:9095c7ef', 'hash:8e04becc', 'hash:c6619529', 'hash:0114bb0c', 'hash:fb3155d0',
      'hash:47757bf5', 'hash:685f34e1',
    ],
  },
  i01: {
    figures: ['bio-9-13'],
    quizIds: [
      'hash:a8933b20', 'hash:e399eb9e', 'hash:076e0642', 'hash:c749f39b', 'hash:98e3162c', 'hash:fb3155d0',
      'hash:5d49841f', 'hash:47757bf5', 'hash:685f34e1',
      '0751eaa9-e019-41c2-85e3-08fd323b1e26', '6b3ee16a-f70a-41df-b41d-17691a0b41f9', '7fb64c50-7ee4-495e-a7f2-5a656e63eb8d',
    ],
  },
  i02: {
    figures: ['bio-9-12'],
    quizIds: [
      'hash:f9d96148', 'hash:804bf26e', 'hash:e5924f1e', 'hash:185aaaff', 'hash:15a38a84', 'hash:fb3155d0',
      'hash:47757bf5', 'hash:685f34e1',
    ],
  },
  i03: {
    figures: ['bio-9-14'],
    quizIds: [
      'hash:75bb1144', 'hash:2cadc64d', 'hash:ebf41bfa', 'hash:5a60c734', 'hash:25ac730c', 'hash:5f3cd74b',
      'hash:fe375f15',
    ],
  },
  i04: {
    quizIds: [
      'hash:7cc28bc1', 'hash:5f50b981', 'hash:f2e2d87c', 'hash:d204b9b3', 'hash:50d51f5e', 'hash:2f149047',
      'hash:35f81fb3', 'hash:06c03f2d', 'hash:a8687d8f',
      'be831fc7-4a18-4a8c-a65e-d93ebf7ebe5b', '916eef94-6506-4119-ad1d-d2f76dae8d67',
    ],
  },
  i05: {
    figures: ['bio-9-15'],
    quizIds: [
      'hash:90518592', 'hash:6445618f', 'hash:971fabc7', 'hash:bff047ef', 'hash:06081992', 'hash:2f149047',
      'hash:06c03f2d', 'hash:a8687d8f',
      'be831fc7-4a18-4a8c-a65e-d93ebf7ebe5b',
    ],
  },
  i06: {
    quizIds: [
      'hash:da85317e', 'hash:487ae68d', 'hash:fe7a216f', 'hash:c10fb975', 'hash:a04ad805', 'hash:2f149047',
      'hash:06c03f2d', 'hash:a8687d8f',
      'be831fc7-4a18-4a8c-a65e-d93ebf7ebe5b', '482cc8c0-695c-4b04-8644-7905338f81ac',
      'web:9:11',
    ],
  },
  i07: {
    quizIds: [
      'hash:9a7f3f02', 'hash:9c813426', 'hash:75b900f4', 'hash:51705c1c', 'hash:8bc1be2e', 'hash:be90c02c',
      'hash:c06f48d8', 'hash:71e8bf85',
      'd0593f1d-76b9-44a6-a06c-c2b52897a5bb', '4ce07baf-e564-467f-926a-d1d34e170f02',
      'web:9:11',
    ],
  },
  j01: {
    quizIds: [
      'hash:b1865807', 'hash:3b4ba478', 'hash:ad07435f', 'hash:d189e123', 'hash:fa1adfa7', 'hash:be90c02c',
      'hash:c06f48d8', 'hash:71e8bf85',
      'bf314c39-e1e8-450b-a0a3-fcc62adca04a',
    ],
  },
  j02: {
    quizIds: [
      'hash:4a267223', 'hash:4c8cc9a4', 'hash:2eefb1a0', 'hash:18f307b8', 'hash:1d29a2e6', 'hash:be90c02c',
      'hash:c06f48d8', 'hash:71e8bf85',
      '1b5bbaa3-10d6-4f51-9c99-96b19ae76dba',
      'web:9:07', 'textbook:9:04',
    ],
  },
  j03: {
    quizIds: [
      'hash:5abf793e', 'hash:6b0effd4', 'hash:7f63baa3', 'hash:49e07c08', 'hash:134e609a', 'hash:9fafdcaa',
      'hash:ee292589', 'hash:9b89eacf',
      'web:9:10',
    ],
  },
  j04: {
    figures: ['bio-9-16'],
    quizIds: [
      'hash:99733db4', 'hash:5907e168', 'hash:4b66c8a7', 'hash:240e8e77', 'hash:51e991c0', 'hash:9fafdcaa',
      'hash:ee292589', 'hash:9b89eacf',
      'textbook:9:05',
    ],
  },
  k01: {
    figures: ['bio-9-17'],
    quizIds: [
      'hash:11f511f1', 'hash:4bf60368', 'hash:cec05ebb', 'hash:3d5cb8c0', 'hash:cc7ce3d9', 'hash:b2100e4e',
      'web:9:07', 'textbook:9:04',
    ],
  },
  k02: {
    quizIds: [
      'hash:b26c9f8f', 'hash:5e2a6158', 'hash:2b2dae85', 'hash:6676e935', 'hash:e547d9e0', 'hash:9fafdcaa',
      'hash:ee292589', 'hash:9b89eacf',
      'a68e19ac-a582-4592-8179-31ad6941596f',
    ],
  },
  l01: {
    figures: ['bio-9-18'],
    quizIds: [
      'hash:baecaa65', 'hash:813d5b79', 'hash:9a322aa3', 'hash:3d5cb8c0', 'hash:035572dc', 'hash:31cb0b89',
      'web:9:07', 'web:9:10', 'textbook:9:04',
    ],
  },
  m01: {
    quizIds: [
      'hash:ed0a3fd9', 'hash:a0da2b0f', 'hash:dc74b412', 'hash:3d5cb8c0', 'hash:6f82a534', 'hash:6923ac34',
      'hash:ce34b1cf',
      'textbook:9:05',
    ],
  },
  m02: {
    quizIds: [
      'hash:8ee35ae9', 'hash:160c57a7', 'hash:a0a0024d', 'hash:6f82a534', 'hash:dacda493', 'hash:ff5d5e4b',
      'hash:7b79d2a5',
      'web:9:07', 'review:9:06',
    ],
  },
  m03: {
    figures: ['bio-9-19'],
    quizIds: [
      'hash:8839ef00', 'hash:94491f3a', 'hash:e3644664', 'hash:30c47172', 'hash:e4a8b889', 'hash:5b217b8d',
      'hash:ab308e27', 'hash:aa412528',
      'bcafac22-3bc8-4f45-a65a-30c9735c44e6',
    ],
  },
  m04: {
    figures: ['bio-9-20'],
    quizIds: [
      'hash:5ee551f8', 'hash:64dc2ef0', 'hash:6d010ba3', 'hash:2f2327be', 'hash:e88051c3', 'hash:5b217b8d',
      'hash:ab308e27', 'hash:aa412528',
      '5ac6e5e4-77d0-45e2-a06a-8d66a56ee8af', '4e19d868-d070-4c23-ba95-92a91f1380c6', '0eae6610-3e29-4ec3-9d37-9349af269f49',
    ],
  },
  n01: {
    quizIds: [
      'hash:967149b4', 'hash:dcb210ba', 'hash:d8a0a6f8', 'hash:3d5cb8c0', 'hash:6f82a534', 'hash:56560ed4',
      'hash:2b89a540',
      'textbook:9:05', 'review:9:07',
    ],
  },
  n02: {
    figures: ['bio-9-21'],
    quizIds: [
      'hash:a94b7457', 'hash:f9d3761e', 'hash:20aa3d87', 'hash:e84db687', 'hash:0027b2c9', 'hash:5b217b8d',
      'hash:ab308e27', 'hash:aa412528',
      '6a677976-92e3-4fee-a6e7-dc7c04900533', 'b52ffbc3-54fd-48fd-85dd-c0a6cb8fcee4',
    ],
  },
  n03: {
    quizIds: [
      'hash:e7540d89', 'hash:7bac4484', 'hash:6be38b73', 'hash:79ea5ce9', 'hash:6948f760', 'hash:91fe1314',
      'hash:a2074fc7', 'hash:5e309c2e',
      'ae77bf9f-4a46-4b11-a521-a7ef89416c4f',
    ],
  },
  n04: {
    quizIds: [
      'hash:95ef388a', 'hash:32ff87bf', 'hash:e0badf30', 'hash:6f82a534', 'hash:b0066a30', 'hash:3688aa75',
    ],
  },
  n05: {
    figures: ['bio-9-22'],
    quizIds: [
      'hash:9c35a9dc', 'hash:a10e0da0', 'hash:ce2358a3', 'hash:d92d7335', 'hash:0a1837cb', 'hash:91fe1314',
      'hash:a2074fc7', 'hash:5e309c2e',
      'web:9:11', 'review:9:07',
    ],
  },
  o01: {
    figures: ['bio-9-23'],
    quizIds: [
      'hash:74fd94af', 'hash:38c7687f', 'hash:89593c2c', 'hash:07c01d85', 'hash:2c8721b1', 'hash:0e632d19',
      'web:9:02',
    ],
  },
  o02: {
    quizIds: [
      'hash:77623ead', 'hash:20b34732', 'hash:71d6806e', 'hash:07c01d85', 'hash:5ce9f3c8', 'hash:d30195a6',
      'review:9:05',
    ],
  },
  o03: {
    quizIds: [
      'hash:8bee46ba', 'hash:3430ecdc', 'hash:32f80b75', 'hash:4f484436', 'hash:81e863c1', 'hash:91fe1314',
      'hash:a2074fc7', 'hash:5e309c2e',
    ],
  },
  o04: {
    quizIds: [
      'hash:032a6fa9', 'hash:f7234a09', 'hash:fb749a3e', 'hash:df05d777', 'hash:ef60da62', 'hash:bb3062b4',
      'hash:2b8c0cfa',
      '38d57657-242e-4251-8605-70b9f8495749',
      'web:9:03',
    ],
  },
  o05: {
    quizIds: [
      'hash:e4cf499d', 'hash:33f741c7', 'hash:093e6c00', 'hash:df05d777', 'hash:97e0e4c1', 'hash:49abe33b',
      'web:9:03',
    ],
  },
  p01: {
    quizIds: [
      'hash:d633bc80', 'hash:38a9160c', 'hash:0f621412', 'hash:b0436c20', 'hash:0a29b74a', 'hash:edfe4435',
      'hash:ccd5282c', 'hash:dc61eb40', 'hash:64e5623a',
      '8e5e6a02-1118-478a-adda-fe30e30733f1',
    ],
  },
  p02: {
    figures: ['bio-9-24'],
    quizIds: [
      'hash:6c902cca', 'hash:2eacdf49', 'hash:f7bc55de', 'hash:a6b59f3e', 'hash:0fa3cd42', 'hash:edfe4435',
      'hash:dc61eb40', 'hash:64e5623a',
    ],
  },
  p03: {
    figures: ['bio-9-25'],
    quizIds: [
      'hash:8f4f17f4', 'hash:be1723e9', 'hash:743a4f4a', 'hash:df7d8186', 'hash:01439310', 'hash:edfe4435',
      'hash:dc61eb40', 'hash:64e5623a',
      'textbook:9:06',
    ],
  },
  p04: {
    quizIds: [
      'hash:dd8980c2', 'hash:5ea3a5a4', 'hash:088a5c03', 'hash:df05d777', 'hash:2969339f', 'hash:03877b95',
      '54812b75-acd1-4aef-95b7-6005083012d0',
      'web:9:03',
    ],
  },
  q01: {
    quizIds: [
      'hash:3c808c80', 'hash:9d4dbd54', 'hash:130d3e7c', 'hash:147ad128', 'hash:6422f842', 'hash:c5c6649b',
      'textbook:9:07',
    ],
  },
  r01: {
    quizIds: [
      'hash:1718dad1', 'hash:1ef1d357', 'hash:7427a7b5', 'hash:147ad128', 'hash:9056796c', 'hash:36869766',
      'hash:444291e6',
      'web:9:14',
    ],
  },
  r02: {
    quizIds: [
      'hash:f3bcc0bd', 'hash:154285b4', 'hash:c18ad2c4', 'hash:d35d1714', 'hash:bb7722af', 'hash:b2873c2d',
      'hash:07db4313', 'hash:416033f6',
      'a21b4dfa-14cd-45fc-9530-911e723cca36',
    ],
  },
  r03: {
    figures: ['bio-9-26'],
    quizIds: [
      'hash:61593641', 'hash:94a6d762', 'hash:68e676e7', 'hash:97587e06', 'hash:72598456', 'hash:4a02817b',
      'hash:f6b6db5a',
      'web:9:12',
    ],
  },
  r04: {
    quizIds: [
      'hash:52761995', 'hash:22099d73', 'hash:646e0c5f', 'hash:73ecdee1', 'hash:1c40da7a', 'hash:b2873c2d',
      'hash:07db4313', 'hash:416033f6',
      '005fb442-dec4-47bf-8a6c-50038c003bfb', 'a21b4dfa-14cd-45fc-9530-911e723cca36',
    ],
  },
  r05: {
    quizIds: [
      'hash:e351a42a', 'hash:538f2e18', 'hash:fd5595ae', 'hash:d2ef4612', 'hash:cf54d232', 'hash:b2873c2d',
      'hash:07db4313', 'hash:416033f6',
      'a21b4dfa-14cd-45fc-9530-911e723cca36',
    ],
  },
  r06: {
    figures: ['bio-9-27'],
    quizIds: [
      'hash:131fe2f0', 'hash:48e2a3cd', 'hash:ad449ca9', 'hash:22bdab69', 'hash:4f0c0939', 'hash:0d402339',
      'hash:94ba825d', 'hash:44c9fed9',
      'dd5b22d9-9b3e-4c34-a96a-726b50d0ba0c',
    ],
  },
  s01: {
    figures: ['bio-9-28'],
    quizIds: [
      'hash:2e83d8bc', 'hash:f8e1784a', 'hash:9afc54e3', 'hash:147ad128', 'hash:5ec28be4', 'hash:d05fb8f9',
      '160ff6b3-b858-45c1-8edb-bc4b3669a03d', 'dd3248cd-d9c9-47b1-a9a3-8d2b37637d45',
      'web:9:14', 'textbook:9:07',
    ],
  },
  t01: {
    quizIds: [
      'hash:911e9b41', 'hash:a4c66236', 'hash:d1063010', 'hash:147ad128', 'hash:f8e156b4', 'hash:e1e6f679',
      'hash:2bb93303',
    ],
  },
  t02: {
    quizIds: [
      'hash:54690a45', 'hash:73712bb6', 'hash:b4ec4eb6', 'hash:fb03aebd', 'hash:257b3bb0', 'hash:0d402339',
      'hash:94ba825d', 'hash:44c9fed9',
      '497fe898-2f01-4395-a076-a37e067ddcb6', '7af8a475-9015-4b73-97b1-5c774ce947fa', '9da42871-8258-4bf6-bc4a-5ec6dcead78e',
      'a91dd6f3-638b-481f-af9e-722bb96f5527',
    ],
  },
  u01: {
    figures: ['bio-9-29'],
    quizIds: [
      'hash:06103c54', 'hash:52ab242a', 'hash:7bbd6933', 'hash:0e7f3b1c', 'hash:d79a3b2c', 'hash:0d402339',
      'hash:94ba825d', 'hash:44c9fed9',
    ],
  },
  u02: {
    quizIds: [
      'hash:7a10844c', 'hash:f987fe42', 'hash:1ed1520c', 'hash:177f6560', 'hash:fb95ed2c', 'hash:2b2075ef',
      'hash:cb671e04', 'hash:1f2f8f42',
    ],
  },
  v01: {
    quizIds: [
      'hash:2ce9f93c', 'hash:cc86089c', 'hash:b2fb836b', 'hash:a8c445a0', 'hash:ee26e36c', 'hash:2b2075ef',
      'hash:cb671e04', 'hash:1f2f8f42',
    ],
  },
  v02: {
    quizIds: [
      'hash:35204502', 'hash:fcbb5d34', 'hash:2832f34f', 'hash:92897a91', 'hash:5e56ef4e', 'hash:2b2075ef',
      'hash:3daad5dc', 'hash:cb671e04', 'hash:1f2f8f42',
    ],
  },
  v03: {
    figures: ['bio-9-30'],
    quizIds: [
      'hash:585985da', 'hash:80196f81', 'hash:a3ea854a', 'hash:9bc98ea4', 'hash:59f5c8ef', 'hash:fcad9b0a',
      'hash:df332d58', 'hash:dc2d1885',
    ],
  },
  w01: {
    quizIds: [
      'hash:982d4d12', 'hash:fa91f53b', 'hash:cafa2b68', 'hash:4f362dfa', 'hash:c8812433', 'hash:fcad9b0a',
      'hash:df332d58', 'hash:dc2d1885',
    ],
  },
  x01: {
    figures: ['bio-9-31', 'bio-9-32'],
    quizIds: [
      'hash:65983313', 'hash:fbb25a45', 'hash:395efe40', 'hash:97587e06', 'hash:503d2f15', 'hash:e6418382',
    ],
  },
  x02: {
    quizIds: [
      'hash:a727561b', 'hash:e80d2cb9', 'hash:717e963e', 'hash:75f8977a', 'hash:e0b8dffb', 'hash:fcad9b0a',
      'hash:df332d58', 'hash:dc2d1885',
    ],
  },
  x03: {
    quizIds: [
      'hash:74ecea7f', 'hash:214d1fdd', 'hash:de9b2c58', 'hash:97587e06', 'hash:538f0f89', 'hash:5580fbcb',
    ],
  },
  y01: {
    quizIds: [
      'hash:15fa6cde', 'hash:95c964a3', 'hash:43505c9d', 'hash:14f1d1a8', 'hash:4c953376', 'hash:4316e08c',
      'hash:1467e241', 'hash:87d1ec94',
    ],
  },
  z01: {
    quizIds: [
      'hash:c9b58cb7', 'hash:029ca3eb', 'hash:577fb371', 'hash:68f278e2', 'hash:d890021f', 'hash:e52bd8b0',
      'web:9:04',
    ],
  },
  aa01: {
    quizIds: [
      'hash:57a3e8c4', 'hash:bc1ea3fa', 'hash:77354309', 'hash:68f278e2', 'hash:97587e06', 'hash:716ca7b9',
      'hash:8d2b8c22',
      'web:9:04', 'web:9:12', 'textbook:9:08', 'review:9:08',
    ],
  },
  aa02: {
    figures: ['bio-9-33'],
    quizIds: [
      'hash:7f5fba88', 'hash:28723ae3', 'hash:0d7230c7', 'hash:68f278e2', 'hash:a719e076', 'hash:821c2872',
      '1c8490c6-e7bf-46d7-aa0f-c6550e60fb20',
      'web:9:04', 'textbook:9:08',
    ],
  },
  aa03: {
    quizIds: [
      'hash:0270d42b', 'hash:5f779386', 'hash:a780e520', 'hash:e7b1acc9', 'hash:28838beb', 'hash:4316e08c',
      'hash:1467e241', 'hash:87d1ec94',
      '175b03f4-76ab-4743-930a-23470a6cf570', '5a9914d6-b37f-416a-bff5-6202fe0ecfd6',
    ],
  },
  aa04: {
    quizIds: [
      'hash:968a5eb7', 'hash:c2648438', 'hash:c43f02bd', 'hash:297a067a', 'hash:7766abec', 'hash:4316e08c',
      'hash:8db09cde', 'hash:1467e241', 'hash:87d1ec94',
    ],
  },
  aa05: {
    quizIds: [
      'hash:e61e8579', 'hash:79eec812', 'hash:7da21f71', 'hash:9dcfaa57', 'hash:55ec7100', 'hash:d49c35a1',
      'hash:2180ee75', 'hash:7ad63753',
      'd4b45770-1349-4db3-8459-989b204feac3',
    ],
  },
  ab01: {
    quizIds: [
      'hash:9906d755', 'hash:8757b7d6', 'hash:8c87a6c7', 'hash:68f278e2', 'hash:4ef3652c', 'hash:1df2611c',
      'web:9:04',
    ],
  },
  ab02: {
    figures: ['bio-9-34'],
    quizIds: [
      'hash:e5ca812f', 'hash:25afd5ff', 'hash:df00bf3e', 'hash:82b1f715', 'hash:7d283eea', 'hash:d49c35a1',
      'hash:2180ee75', 'hash:7ad63753',
      '0c9e31aa-7f78-40b0-b807-ae3989840d26', 'd4b45770-1349-4db3-8459-989b204feac3',
    ],
  },
  ab03: {
    quizIds: [
      'hash:cf1a922c', 'hash:640e0ef0', 'hash:7de062ae', 'hash:1cde5957', 'hash:3c9c147c', 'hash:d49c35a1',
      'hash:6a651b3a', 'hash:2180ee75', 'hash:7ad63753',
      'd4b45770-1349-4db3-8459-989b204feac3',
    ],
  },
  ab04: {
    figures: ['bio-9-35'],
    quizIds: [
      'hash:786177ac', 'hash:151d7d13', 'hash:5be2e169', 'hash:6a81244b', 'hash:143ddd8b', 'hash:2fdf1603',
      'hash:b07c1c82', 'hash:14512f1a',
      '8e332ef6-8676-49a3-8925-0cc3a3646fe4',
      'web:9:04',
    ],
  },
  ac01: {
    quizIds: [
      'hash:e8b3f54f', 'hash:5e97a1d6', 'hash:500fa070', 'hash:97587e06', 'hash:51bc067c', 'hash:a51fc995',
      'hash:ed76cb76', 'hash:f2c3e288', 'hash:ff25ace6',
      'aacea7a9-5f54-424b-8bbd-5e1789540854', 'f8a2630c-78ff-4857-8c63-79dd7f3cc1f3',
      'web:9:12',
    ],
  },
  ac02: {
    quizIds: [
      'hash:56802468', 'hash:27d5c689', 'hash:074deea3', 'hash:1ec0fb17', 'hash:cb1725d7', 'hash:2fdf1603',
      'hash:b07c1c82', 'hash:14512f1a',
    ],
  },
  ac03: {
    figures: ['bio-9-36'],
    quizIds: [
      'hash:78bf8b50', 'hash:af77c602', 'hash:e7740007', 'hash:578ec530', 'hash:e760b88a', 'hash:2fdf1603',
      'hash:9b6fead9', 'hash:b07c1c82', 'hash:14512f1a',
      '3be88bc9-6cdb-41c6-99b6-04d990768013',
    ],
  },
  ac04: {
    quizIds: [
      'hash:1e4b90b8', 'hash:465ceff3', 'hash:9dc32504', 'hash:70a8336a', 'hash:cdd33ba6', 'hash:ed76cb76',
      'hash:f0073ae9', 'hash:f2c3e288', 'hash:ff25ace6',
      'aacea7a9-5f54-424b-8bbd-5e1789540854', 'ba8825d7-1b2d-4134-8698-39a43e9d6c6a',
    ],
  },
  ac05: {
    quizIds: [
      'hash:874bddce', 'hash:ff3c0247', 'hash:0e23bfd6', 'hash:e18e46f9', 'hash:956766a3', 'hash:ed76cb76',
      'hash:f2c3e288', 'hash:ff25ace6',
      'aacea7a9-5f54-424b-8bbd-5e1789540854', '211deca7-13e6-4dba-a2f2-79439d84db1d', '83076d8a-1bd3-4404-b6b3-db9d40dad93e',
    ],
  },
} as const satisfies ChapterSources;

export const ch12Sources = {
  a01: {
    figures: ['c12-01'],
    quizIds: [
      'hash:fd1e1dc8', 'hash:86bd35d7', 'hash:e64745ce',
    ],
  },
  a02: {
    figures: ['c12-02'],
    quizIds: [
      'hash:ac91e35f', 'hash:8d626552', 'hash:a045ecee',
    ],
  },
  a03: {
    quizIds: [
      'hash:38aeef2c', 'hash:aea9b655', 'hash:60d54246',
    ],
  },
  a04: {
    figures: ['c12-03'],
    quizIds: [
      'hash:ac150823', 'hash:03d61913', 'hash:60bead38',
    ],
  },
  a05: {
    quizIds: [
      'hash:b596e6c4', 'hash:e568c884', 'hash:b78957e1',
    ],
  },
  a06: {
    quizIds: [
      'hash:81617049', 'hash:b784c10d', 'hash:7f67068f',
    ],
  },
  b01: {
    quizIds: [
      'hash:7e740f1f', 'hash:ea2206e6', 'hash:50052ed7',
      'textbook:12:01',
    ],
  },
  b02: {
    figures: ['c12-04'],
    quizIds: [
      'hash:26b3829f', 'hash:51ea915f', 'hash:6ccb06e3',
      'textbook:12:01',
    ],
  },
  b03: {
    figures: ['c12-05'],
    quizIds: [
      'hash:fda172af', 'hash:d390d3c2', 'hash:0e31177c',
    ],
  },
  b04: {
    quizIds: [
      'hash:28e4427d', 'hash:b1ca9a34', 'hash:a3fb8768',
    ],
  },
  b05: {
    figures: ['c12-06'],
    quizIds: [
      'hash:e60e43ec', 'hash:73dd52ce', 'hash:18ca60cf',
    ],
  },
  b06: {
    quizIds: [
      'hash:c46ca9f6', 'hash:4ca88300', 'hash:a43f2acf',
    ],
  },
  b07: {
    quizIds: [
      'hash:2d1df5f5', 'hash:00fe35c5', 'hash:0d9e2309',
    ],
  },
  b08: {
    quizIds: [
      'hash:565ccab4', 'hash:55b0fa31', 'hash:6d9e790e',
    ],
  },
  c01: {
    figures: ['c12-07'],
    quizIds: [
      'hash:bcae1964', 'hash:93ed5377', 'hash:01051e1d',
    ],
  },
  c02: {
    quizIds: [
      'hash:b820a8f7', 'hash:e5360fa7', 'hash:05e0a6af',
    ],
  },
  c03: {
    quizIds: [
      'hash:adba7f76', 'hash:8e80a1ab', 'hash:3b361eec',
    ],
  },
  c04: {
    quizIds: [
      'hash:868d3f8a', 'hash:20528dd3', 'hash:b5409c36',
    ],
  },
  c05: {
    quizIds: [
      'hash:f5d90b78', 'hash:7ee6d635', 'hash:f5a5afbd',
    ],
  },
  c06: {
    quizIds: [
      'hash:085807ea', 'hash:a46bd8a8', 'hash:6fc7427a',
    ],
  },
  c07: {
    quizIds: [
      'hash:417335fd', 'hash:9f162487', 'hash:6007d64f',
    ],
  },
  d01: {
    figures: ['c12-08'],
    quizIds: [
      'hash:c2508dec', 'hash:4ef3a699', 'hash:8aceb6af',
    ],
  },
  d02: {
    quizIds: [
      'hash:ceaa89a4', 'hash:5163c0b6', 'hash:7fd36223',
    ],
  },
  d03: {
    quizIds: [
      'hash:61391eca', 'hash:05e4ef5d', 'hash:403a320b',
      'textbook:12:02',
    ],
  },
  e01: {
    quizIds: [
      'hash:79a983dd', 'hash:7e294214', 'hash:a98063cf',
    ],
  },
  e02: {
    figures: ['c12-09'],
    quizIds: [
      'hash:56d81dff', 'hash:6214e4d5', 'hash:96d4b917',
    ],
  },
  e03: {
    quizIds: [
      'hash:1c4ee867', 'hash:e28a7c90', 'hash:897877d5',
    ],
  },
  e04: {
    figures: ['c12-10'],
    quizIds: [
      'hash:496e0eee', 'hash:259e9cba', 'hash:c5ebdb49',
    ],
  },
  e05: {
    figures: ['c12-11'],
    quizIds: [
      'hash:88a066e1', 'hash:68409a33', 'hash:dc9a1bbb',
    ],
  },
  e06: {
    quizIds: [
      'hash:aa4be4fb', 'hash:04cb4bba', 'hash:3a2d99fe',
    ],
  },
  e07: {
    figures: ['c12-12'],
    quizIds: [
      'hash:8cc31c5f', 'hash:2fa70538', 'hash:406923bf',
      'textbook:12:03',
    ],
  },
  e08: {
    quizIds: [
      'hash:1e69e30c', 'hash:7a4d59a6', 'hash:0519b77f',
    ],
  },
  e09: {
    figures: ['c12-13'],
    quizIds: [
      'hash:653094a2', 'hash:4faffc19', 'hash:426ff700',
    ],
  },
  e10: {
    quizIds: [
      'hash:3ef157d2', 'hash:8f4a29f5', 'hash:8322c530',
    ],
  },
  e11: {
    quizIds: [
      'hash:7859fcd8', 'hash:7e0b4a0f', 'hash:033ffdd4',
    ],
  },
  f01: {
    quizIds: [
      'hash:7e0028cb', 'hash:a5804d11', 'hash:ece497cb',
    ],
  },
  f02: {
    quizIds: [
      'hash:a7b32a02', 'hash:68e03212', 'hash:c3616f72',
    ],
  },
  f03: {
    quizIds: [
      'hash:553a00e9', 'hash:bb3bd50c', 'hash:a60bc360',
    ],
  },
  g01: {
    quizIds: [
      'hash:2afcbb41', 'hash:8656f279', 'hash:792e8c10',
    ],
  },
  g02: {
    quizIds: [
      'hash:c72c79ae', 'hash:1b69845e', 'hash:ef42e297',
    ],
  },
  h01: {
    quizIds: [
      'hash:ea95f3f2', 'hash:7c769785', 'hash:c9e50cf6',
      'textbook:12:04',
    ],
  },
  h02: {
    figures: ['c12-14'],
    quizIds: [
      'hash:5e424e64', 'hash:f0b348a6', 'hash:ba0ae031',
      'textbook:12:04',
    ],
  },
  h03: {
    quizIds: [
      'hash:e2ebb22e', 'hash:210c5c1e', 'hash:d07d6f7b',
      'textbook:12:04',
    ],
  },
  h04: {
    quizIds: [
      'hash:ad53757d', 'hash:122faff9', 'hash:dfe0ddae',
    ],
  },
  i01: {
    figures: ['c12-15'],
    quizIds: [
      'hash:45e4aae5', 'hash:0af6f15b', 'hash:abccdc3d',
    ],
  },
  i02: {
    quizIds: [
      'hash:9de7e7c8', 'hash:e5153d2a', 'hash:e40c86ea',
    ],
  },
  i03: {
    quizIds: [
      'hash:eb636a87', 'hash:a159c970', 'hash:dcf28b65',
    ],
  },
  i04: {
    figures: ['c12-16'],
    quizIds: [
      'hash:ef8b16d6', 'hash:419b17f2', 'hash:bf578b88',
    ],
  },
  i05: {
    quizIds: [
      'hash:286a07e2', 'hash:1f5afc0f', 'hash:ca65ed99', 'hash:56311d1d',
    ],
  },
  i06: {
    quizIds: [
      'hash:fa426231', 'hash:8934dbcd', 'hash:b9f8fb10',
      'textbook:12:05',
    ],
  },
  j01: {
    quizIds: [
      'hash:4b8cac1a', 'hash:ce0060c8', 'hash:18aa68ea',
    ],
  },
  j02: {
    quizIds: [
      'hash:b5704370', 'hash:9f7a6476', 'hash:ca76c0b6',
    ],
  },
  j03: {
    quizIds: [
      'hash:df4519cc', 'hash:74412cef', 'hash:99db0889',
    ],
  },
  k01: {
    figures: ['c12-17'],
  },
  k02: {},
  k03: {
    figures: ['c12-18'],
  },
  k04: {
    figures: ['c12-19'],
  },
  k05: {},
  m01: {},
  m02: {
    figures: ['c12-20'],
  },
  n01: {
    quizIds: [
      'hash:1b525250', 'hash:1f44433a', 'hash:1fa8672f',
    ],
  },
  n02: {
    quizIds: [
      'hash:34cc4149', 'hash:68eb3104', 'hash:0b893cf9',
    ],
  },
  n03: {
    figures: ['c12-p293a', 'c12-p293b'],
    quizIds: [
      'hash:de9f3d51', 'hash:b47ab962', 'hash:0effdb02',
    ],
  },
  n04: {
    figures: ['c12-p294a'],
    quizIds: [
      'hash:1e93a5b9', 'hash:95c1be49', 'hash:21a3f44d',
    ],
  },
} as const satisfies ChapterSources;

export const ch13Sources = {
  a01: {
    figures: ['c13-02'],
    quizIds: [
      'hash:dead0b77', 'hash:4d37362f', 'hash:b5dd1dce',
    ],
  },
  a02: {
    quizIds: [
      'hash:dead0b77', 'hash:3cd15383', 'hash:b75a8571', 'hash:9de15f42', 'hash:3bc748f7',
    ],
  },
  b01: {
    figures: ['c13-03'],
    quizIds: [
      'hash:3cd15383', 'hash:b122d377', 'hash:14cdd5a5',
      'textbook:13:01',
    ],
  },
  b02: {
    quizIds: [
      'hash:a69f1670', 'hash:26e1752d', 'hash:b820f19d', 'hash:d95f5167',
      'cbd1f26e-5242-4eea-a243-d92701cd6da3',
    ],
  },
  b03: {
    quizIds: [
      'hash:091862db', 'hash:f44a5521', 'hash:edc41cba',
      'textbook:13:01',
    ],
  },
  c01: {
    figures: ['c13-04'],
    quizIds: [
      'hash:b75a8571', 'hash:ebd01922', 'hash:b67089ab',
      'textbook:13:02',
    ],
  },
  c02: {
    figures: ['c13-05'],
    quizIds: [
      'hash:091862db', 'hash:02d17bd2', 'hash:9ab8b174', 'hash:b9f09d33',
    ],
  },
  c03: {
    quizIds: [
      'hash:679fb9c7', 'hash:8b2fba77', 'hash:4def0110', 'hash:a23c17af',
    ],
  },
  c04: {
    figures: ['c13-06'],
    quizIds: [
      'hash:b003cc14', 'hash:2f1cd213', 'hash:f06dc99d', 'hash:78155915',
      'textbook:13:03',
    ],
  },
  d01: {
    quizIds: [
      'hash:15e86a34', 'hash:4dfb1665', 'hash:22b77fef',
    ],
  },
  d02: {
    figures: ['c13-07'],
    quizIds: [
      'hash:15e86a34', 'hash:16ffb47e', 'hash:878ae2f7', 'hash:dd6931b8',
      'textbook:13:04',
    ],
  },
  d03: {
    figures: ['c13-08'],
    quizIds: [
      'hash:b003cc14', 'hash:072030b4', 'hash:0accb095', 'hash:269c41ef', 'hash:78155915',
    ],
  },
  d04: {
    quizIds: [
      'hash:16ffb47e', 'hash:6ac186dd', 'hash:b79c748a',
    ],
  },
  e01: {
    figures: ['c13-09'],
    quizIds: [
      'hash:3d1ab59a', 'hash:dcb9a0b3', 'hash:3494fbf0',
    ],
  },
  e02: {
    figures: ['c13-10'],
    quizIds: [
      'hash:3d1ab59a', 'hash:5d02ae2f', 'hash:057e8a81',
    ],
  },
  f01: {
    figures: ['c13-11'],
    quizIds: [
      'hash:ce2bdafb', 'hash:895780a3', 'hash:f9bc104c',
    ],
  },
  f02: {
    quizIds: [
      'hash:ce2bdafb', 'hash:33edbf54', 'hash:100ec290',
    ],
  },
  f03: {
    quizIds: [
      'hash:ce2bdafb', 'hash:17cdfb75', 'hash:7c9c5b00', 'hash:41f5fdb2',
    ],
  },
  f04: {
    quizIds: [
      'hash:ce2bdafb', 'hash:17cdfb75', 'hash:a06153e4', 'hash:7e1a21ae',
    ],
  },
  g01: {
    figures: ['c13-12'],
    quizIds: [
      'hash:3d1ab59a', 'hash:f5973b59', 'hash:62d9bc50', 'hash:46daf42c', 'hash:2bc8e940',
      'textbook:13:05', 'textbook:13:06',
    ],
  },
  g02: {
    figures: ['c13-13'],
    quizIds: [
      'hash:2aded197', 'hash:fd21ad0d', 'hash:23961ff1', 'hash:47c3b71a',
      'textbook:13:06',
    ],
  },
  g03: {
    figures: ['c13-01', 'c13-14'],
    quizIds: [
      'hash:fd21ad0d', 'hash:b9d2b970', 'hash:330c461e',
    ],
  },
  g04: {
    quizIds: [
      'hash:2aded197', 'hash:352bcc07', 'hash:51e7e5af', 'hash:dda7bb70',
    ],
  },
  h01: {
    figures: ['c13-15'],
    quizIds: [
      'hash:c9cfeeae', 'hash:7bca7a71', 'hash:06a6a501',
    ],
  },
  h02: {
    figures: ['c13-16', 'c13-17'],
    quizIds: [
      'hash:c9cfeeae', 'hash:5a19e66e', 'hash:eba1e748', 'hash:3fcae20d',
      'textbook:13:07',
    ],
  },
  h03: {
    figures: ['c13-18'],
    quizIds: [
      'hash:f5973b59', 'hash:c9cfeeae', 'hash:5a19e66e', 'hash:fbc9d3c3', 'hash:828b2cb8',
    ],
  },
  h04: {
    figures: ['c13-19'],
    quizIds: [
      'hash:62d9bc50', 'hash:e79a952c', 'hash:4b1c6b37',
    ],
  },
  i01: {
    quizIds: [
      'hash:1b49d93a', 'hash:cedc47fb', 'hash:5a126f07',
      'textbook:13:08',
    ],
  },
  i02: {
    quizIds: [
      'hash:1b49d93a', 'hash:2d6a8a0f', 'hash:59de03dd',
      'textbook:13:08',
    ],
  },
  i03: {
    quizIds: [
      'hash:1b49d93a', 'hash:f45a2ac5', 'hash:ad2c2455',
    ],
  },
  j01: {
    figures: ['c13-20'],
    quizIds: [
      'hash:c9cfeeae', 'hash:5a19e66e', 'hash:a2825e53', 'hash:b9584e5f',
    ],
  },
} as const satisfies ChapterSources;
