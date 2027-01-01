// 그림은 친구가 등장할 때 불러요. 같은 친구의 표정과 놀이에 같은 파일을 써요.
window.CHAR_IMG = Object.fromEntries(
  'turtle shark fish whale penguin octo crab dolphin rabbit deer raccoon tiger puppy giraffe yuju yuju_play cat bear panda elephant lion monkey fox squirrel chick pig sheep koala'
    .split(' ').map(id => [id, new URL('chars/' + id + '.webp', document.baseURI).href])
);
