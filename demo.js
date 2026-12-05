const $=id=>document.getElementById(id);
// Invented examples only. Array order is most recent first.
const rows=[
 ['AGY','paper-kit','14:32',['整理导出选项','Organize export options'],['把 PDF 和文本导出放在一起。','Group the PDF and text exports.'],['导出菜单现在按格式列出选项。','The export menu now lists its options by format.']],
 ['CC','field-notes','14:18',['补全空白状态','Add an empty state'],['还没有笔记时显示什么？','What should appear before the first note?'],['列表会显示“新建笔记”入口。','The list offers a Create note action.']],
 ['GPT','paper-kit','13:50',['调整键盘焦点','Fix keyboard focus'],['关闭菜单后把焦点交还给按钮。','Return focus to the button when the menu closes.'],['已补上焦点恢复的交互测试。','An interaction test now covers focus restoration.']],
 ['AGY','field-notes','12:06',['统一日期格式','Align date formats'],['列表和详情使用同一种日期格式。','Use one date format in the list and detail views.'],['两个视图现在共用同一个格式化函数。','Both views now use the same date formatter.']]];
let en=0,filter='All',view='project',active=0;
const names={All:['全部','All'],project:['按项目','By project'],agent:['按智能体','By agent'],recent:['最近','Recent']};
const text=k=>names[k]?.[en]||k;
const translated=[...document.querySelectorAll('[data-en]')].map(el=>[el,el.textContent]);
function button(host,label,pressed,click){const b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('aria-pressed',pressed);b.onclick=click;host.append(b);return b;}
function render(){for(const id of ['filters','views','list'])$(id).replaceChildren();for(const k of ['All','AGY','CC','GPT'])button($('filters'),text(k),k===filter,()=>{filter=k;render();});for(const k of ['project','agent','recent'])button($('views'),text(k),k===view,()=>{view=k;render();});const matches=rows.map((r,i)=>i).filter(i=>filter==='All'||rows[i][0]===filter);if(!matches.includes(active))active=matches[0];const groups=new Map();for(const i of matches){const r=rows[i],key=view==='project'?r[1]:view==='agent'?r[0]:text('recent');if(!groups.has(key))groups.set(key,[]);groups.get(key).push(i);}for(const [key,items] of groups){const heading=document.createElement('small');heading.textContent=key;$('list').append(heading);for(const i of items){const r=rows[i];button($('list'),`${r[3][en]} · ${view==='project'?r[0]:r[1]}${view==='recent'?' · '+r[2]:''}`,i===active,()=>{active=i;render();});}}const r=rows[active];$('meta').textContent=`${r[0]} / ${r[1]} / ${r[2]}`;['title','question','reply'].forEach((id,i)=>$(id).textContent=r[3+i][en]);}
$('lang').onclick=()=>{en=1-en;document.documentElement.lang=en?'en':'zh-CN';$('lang').textContent=en?'中文':'English';$('lang').lang=en?'zh-CN':'en';for(const [el,zh] of translated)el.textContent=en?el.dataset.en:zh;$('readme').href='https://github.com/lizehao-1/OmniCLI/blob/main/'+(en?'README.md':'README.zh-CN.md');render();};
render();
