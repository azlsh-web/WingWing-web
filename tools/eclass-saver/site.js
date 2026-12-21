// 학교 주소와 eclass 화면 주소는 여기 한곳에만 둔다.
// 다른 학교로 바꿀 때는 이 파일과 manifest.json의 host_permissions만 고친다
// (manifest는 JSON이라 가져다 쓸 수 없어서, 둘이 같은지는 todo.test.mjs가 지킨다).

export const HOST = 'https://eclass2.ajou.ac.kr';
export const HOME = HOST + '/ultra/course';
export const TAB_MATCH = HOST + '/*';

// 할 일 항목을 누르면 열리는 eclass 화면
export const link = {
  announcements: (courseId) => HOST + '/ultra/courses/' + courseId + '/announcements',
  grades: (courseId) => HOST + '/ultra/courses/' + courseId + '/grades',
  // 과제·시험 화면. 콘텐츠 id를 모르면(일정에서만 읽은 항목) 그 과목 성적 화면으로 간다
  assessment: (courseId, contentId) =>
    contentId
      ? HOST + '/ultra/courses/' + courseId + '/outline/assessment/' + contentId + '/overview?courseId=' + courseId
      : link.grades(courseId),
};
