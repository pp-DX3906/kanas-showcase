const base=new URL('./',import.meta.url);
const url=path=>new URL(path,base).href;
export const homeUrl=url('forest-meadow/?v=entry-fast-20261206');
export const scenes=Object.freeze({
 lake:{title:'湖岸',url:url('dist/'),manifest:url('dist/assets/streaming/manifest.json'),poster:url('assets/transitions/lake-entry.webp?v=stream-final-20261204'),next:'forest'},
 forest:{title:'森林',url:url('forest-meadow/forest.html'),manifest:url('forest-meadow/assets/streaming/manifest.json?v=opening-20261205'),poster:url('assets/transitions/forest-entry.webp?v=forest-handoff-20261205'),grass:{url:url('forest-meadow/assets/grass-complete.bin'),packed:url('forest-meadow/assets/grass-complete.bin.packed.gz'),count:66364},next:'meadow'},
 meadow:{title:'草甸',url:url('forest-meadow/meadow/'),manifest:url('forest-meadow/meadow/assets/streaming/manifest.json'),poster:url('assets/transitions/meadow-entry.webp?v=full-grass-20261204'),grass:{url:url('forest-meadow/meadow/assets/grass.bin'),packed:url('forest-meadow/meadow/assets/grass.bin.planar.gz'),count:311622},next:'glacial-rock',exitDirection:'right-to-left'},
 'glacial-rock':{title:'冰川羊背石',url:url('glacial-rock/'),entryAssets:[url('glacial-rock/assets/scene.json?v=tree-colors-2'),url('glacial-rock/assets/scene.bin.gz')],poster:url('assets/transitions/glacial-rock-entry.webp'),next:'rock-art',exitDirection:'right-to-left'},
 'rock-art':{title:'吐鲁克岩画',url:url('rock-art/'),entryAssets:[url('rock-art/assets/scene.json'),url('rock-art/assets/scene.bin.gz')],poster:url('assets/transitions/rock-art-entry.webp'),next:null}
});
export const transitionAssets={tree:url('assets/transitions/tree.webp'),leaves:url('assets/transitions/leaves.webp')};
