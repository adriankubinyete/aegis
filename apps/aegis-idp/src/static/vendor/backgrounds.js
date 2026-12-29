/* Ready-made backgrounds of static/hero.js, unchanged, bundled with bun build: React Bits, @paper-design/shaders and preact. Sources, versions, licenses and how to rebuild: NOTICE. */
var J,Ci,Nc,Nt,Qo,Do,Li,_o,_i,jo,Jo,Hc,vo=Symbol.for("pv"),Io={},Oo=[],zc=/^m(i|n|o|s|text|space)$/,ei=Array.isArray,ti=Oo.slice,Kt=Object.assign;function qt(e){e&&e.parentNode&&e.remove()}function po(e,t,o){var i,a,r,n={},u=arguments.length;for(r in t)r=="key"?i=t[r]:r=="ref"&&typeof e!="function"?a=t[r]:n[r]=t[r];return u>2&&(n.children=u>3?ti.call(arguments,2):o),mo(e,n,i,a,null)}function mo(e,t,o,i,a){var r={type:e,props:t,key:o,ref:i,__k:null,__:null,__b:0,__e:null,__c:null,constructor:vo,__v:a||++Ci,__i:-1,__u:0};return!a&&J.vnode&&J.vnode(r),r}function Bt(e){return e.children}function Ht(e,t){this.props=e,this.context=t,this.__g=0}function Wt(e,t){if(t!=null){for(var o;t<e.__k.length;t++)if((o=e.__k[t])&&o.__e)return o.__e;if(typeof e.type!="function"||e.props.__P)return null}return e.__&&Wt(e.__,e.__i+1)}function Mi(e){(8&e.__g||(e.__g|=8,Nt.push(e),Do++))&&Qo==J.debounceRendering||((Qo=J.debounceRendering)||queueMicrotask)(Si)}function Si(){try{for(var e,t,o,i,a,r,n,u=1;Nt.length;)if(J.__k&&J.__k(),Nt.length>u&&Nt.sort(Li),e=Nt.shift(),u=Nt.length,e&&8&e.__g&&(a=e.__P)&&(i=(t=e.__v).__e,r=[],n=[],(o=Kt({constructor:vo},t)).__v=t.__v+1,J.vnode&&J.vnode(o),ii(a,o,t,e.__n,a.namespaceURI,32&t.__u?[i]:null,r,i||Wt(t),32&t.__u,n),o.__v=t.__v,o.__.__k[o.__i]=o,Ui(r,o,n),t.__=t.__e=null,o.__e!=i))for(;(o=o.__)&&o.__c&&!o.props.__P;)o.__e=null,o.__k.some(function(h){return h&&(o.__e=h.__e)})}finally{(Do=Nt.length)&&(Qo||queueMicrotask)(Si)}}function Di(e,t,o,i,a,r,n,u,h,E,p){var T,w,v,R,K,L,X,G=i.__k||Oo;for(ei(t)||(t=[t]),h=Vc(o,t,G,h,L=t.length),T=0;T<L;T++)(v=o.__k[T])!=null&&(w=~v.__i&&G[v.__i]||Io,v.__i=T,X=ii(e,v,w,a,r,n,u,h,E,p),R=v.__e,(w.ref!=v.ref||8&w.__u)&&(w.ref&&ci(w.ref,null,v,w),v.ref&&p.push(v.ref,v.__c||R,v)),K=K||R,!(4&v.__u)||v.__v&&h&&h==w.__e&&typeof v.type=="function"?typeof v.type=="function"&&X!==void 0?h=X:R&&(h=R.nextSibling):h=Ii(v,h,e,!w.__v),w.__&&(w.__=w.__e=null),v.__u&=-21);return o.__e=K,h}function Vc(e,t,o,i,a){var r,n,u,h,E,p,T,w,v,R=o.length,K=R,L=0,X=0,G=e.__k=Array(a);for(r=0;r<a;r++)(n=t[r])!=null&&typeof n!="boolean"&&typeof n!="function"?(typeof n!="object"||n.constructor===String?n=G[r]=mo(null,n):ei(n)?n=G[r]=mo(Bt,{children:n}):n.constructor===vo&&n.__b?n=G[r]=mo(n.type,n.props,n.key,n.ref,n.__v):G[r]=n,h=r+L,n.__=e,n.__b=e.__b+1,u=null,~(E=n.__i=kc(n,o,h,K))&&(K--,(u=o[E])&&(u.__u|=2)),u&&u.__v?(n.__u|=16,E==h-1?L--:E==h+1?L++:E!=h&&(E>h?L--:L++,X=1)):(~E||(a>R?L--:a<R&&L++),typeof n.type!="function"&&(n.__u|=4))):G[r]=null;if(X){for(p=[],T=[],r=0;r<a;r++)if((n=G[r])&&16&n.__u){for(L=0,w=p.length;L<w;)p[v=L+w>>1]<n.__i?L=v+1:w=v;p[L]=n.__i,T[r]=L+1}for(L=p.length;r--;)T[r]&&(T[r]==L?L--:G[r].__u|=4)}if(K)for(r=0;r<R;r++)!(u=o[r])||2&u.__u||(u.__e==i&&(i=Wt(u)),ri(u,u));return i}function Ii(e,t,o,i){var a,r,n,u,h;if(typeof e.type=="function"){if(e.props.__P)return t;if(a=e.__k)for(r=0;r<a.length;r++)(n=a[r])&&(n.__=e,t=Ii(n,t,o,!1));return t}for(t&&!t.parentNode&&(t=Wt(e))&&!t.parentNode&&(t=null),u=e.__e,h=t;h&&h.nodeType==8;)h=h.nextSibling;for(u!=h&&(!i&&o.moveBefore&&u.parentNode?o.moveBefore(u,t):o.insertBefore(u,t||null)),t=u;(t=t&&t.nextSibling)&&t.nodeType==8&&!t.data.startsWith("$s"););return t}function oi(e,t){return t=t||[],e!=null&&typeof e!="boolean"&&(ei(e)?e.some(function(o){oi(o,t)}):t.push(e)),t}function kc(e,t,o,i){var a,r=e.key,n=e.type,u=t[o],h=u&&!(2&u.__u);if(u===null&&r==null||h&&r==u.key&&n==u.type)return o;if(i>(h?1:0)){for(a=o-1;a>=0;a--)if((u=t[a])&&!(2&u.__u)&&r==u.key&&n==u.type)return a;for(a=o+1;a<t.length;a++)if((u=t[a])&&!(2&u.__u)&&r==u.key&&n==u.type)return a}return-1}function gi(e,t,o){o==null&&(o=""),t[0]=="-"?e.setProperty(t,o):e[t]=o}function Lo(e,t,o,i,a){var r,n;if(t=="style")if(typeof o=="string")e.style.cssText=o;else{if(typeof i=="string"&&(e.style.cssText=i=""),i)for(t in i)o&&t in o||gi(e.style,t);if(o)for(t in o)i&&o[t]===i[t]||gi(e.style,t,o[t])}else if(t[0]=="o"&&t[1]=="n")typeof o!="function"&&(o=null),(e.__e||(e.__e={}))[t]=o,o&&typeof i=="function"||(n=Jo[t]||(Jo[t]=qc(t)),(e.__a||(e.__a={}))[t]=jo,r=t!=(t=t.replace(_i,"$1")),(t=t.slice(2))[0]<"a"&&(t=t.toLowerCase()),o?e.addEventListener(t,n,r):e.removeEventListener(t,n,r));else{if(a=="http://www.w3.org/2000/svg")t=t.replace(/xlink(H|:h)/,"h").replace(/sName$/,"s");else if(t!="width"&&t!="height"&&t!="href"&&t!="list"&&t!="form"&&t!="tabIndex"&&t!="download"&&t!="rowSpan"&&t!="colSpan"&&t!="role"&&t!="popover"&&t in e)try{return void(e[t]=o==null?"":o)}catch(u){}if(typeof o=="function")return;o==null||o===!1&&t[4]!="-"?e.removeAttribute(t):e.setAttribute(t,t=="popover"&&o==1?"":o)}}function qc(e){return function(t){var o=this.__e;if(o){if(o=o[e],t[_o]==null)t[_o]=jo++;else if(t[_o]<this.__a[e])return;return o(J.event?J.event(t):t)}}}function ii(e,t,o,i,a,r,n,u,h,E){var p,T,w,v,R,K,L,X,G,j,W,ke,at,nt,Xe,xt,Re,qe,te=t.type;if(t.constructor!==vo)return null;128&o.__u&&(h=32&o.__u,p=o.__c.__z)&&(t.__u|=h,T=r=[],p.nodeType==8?u=So(p,r):r.push(p),u=r[0]||u),(p=J.__b)&&p(t);e:if(typeof te=="function"){w=n.length;try{if(X=t.props,G=(p=te.prototype)&&p.render,j=(p=te.contextType)&&i[p.__c],W=p?j?j.props.value:p.__:i,(v=o.__c)?(t.__c=v,2&v.__g&&(v.__g|=1)):(G?t.__c=v=new te(X,W):(t.__c=v=new Ht(X,W),v.constructor=te,v.render=Wc),j&&j.sub(v),v.state||(v.state={}),v.__n=i,v.__g|=8,v.__h=[],v.__k=[]),G&&(v.__s||(v.__s=v.state),te.getDerivedStateFromProps&&(v.__s==v.state&&(v.__s=Kt({},v.__s)),Kt(v.__s,te.getDerivedStateFromProps(X,v.__s)))),R=v.props,K=v.state,v.__v=t,o.__c){if(X!==R&&G&&!te.getDerivedStateFromProps&&v.componentWillReceiveProps&&v.componentWillReceiveProps(X,W),t.__v==o.__v&&!(8&v.__g)||!(4&v.__g)&&v.shouldComponentUpdate&&v.shouldComponentUpdate(X,v.__s,W)===!1){t.__v!=o.__v&&(v.props=X,v.state=v.__s,v.__g&=-9),t.__e=o.__e,t.__k=o.__k,t.__k.some(function(ce){ce&&(ce.__=t)}),Oo.push.apply(v.__h,v.__k),v.__k=[],v.__h.length&&n.push(v),u=Wt(o);break e}v.componentWillUpdate&&v.componentWillUpdate(X,v.__s,W),G&&v.componentDidUpdate&&v.__h.push(function(){v.componentDidUpdate(R,K,L)})}else G&&!te.getDerivedStateFromProps&&v.componentWillMount&&v.componentWillMount(),G&&v.componentDidMount&&v.__h.push(v.componentDidMount);v.context=W,v.props=X,v.__P=e,v.__g&=-5,ke=J.__r,at=G?1:25;do v.__g&=-9,ke&&ke(t),p=v.render(v.props,v.state=v.__s,v.context);while(8&v.__g&&--at);G&&(Oo.push.apply(v.__h,v.__k),v.__k=[]),v.state=v.__s,v.getChildContext&&(i=Kt({},i,v.getChildContext())),G&&o.__c&&v.getSnapshotBeforeUpdate&&(L=v.getSnapshotBeforeUpdate(R,K)),nt=p&&p.type===Bt&&p.key==null?p.props.children:p,X.__P&&(p=u,a=(e=X.__P).namespaceURI,h=r=null,o.props&&o.props.__P!=e&&(o.__k.some(function(ce){ce&&ri(ce,ce)}),o.__k=null),u=o.__k&&Wt(o,0)),u=Di(e,nt,t,o,i,a,r,n,u,h,E),X.__P&&(t.__e=null,u=p),t.__u&=-161,T&&T.some(qt),v.__h.length&&n.push(v),1&v.__g&&(v.__g&=-4)}catch(ce){if(n.length=w,t.__v=null,h||r)if(ce&&ce.then){if(t.__u|=128|h,r){for(~(Re=r.indexOf(u||void 0))||(Re=r.length);(qe=r[Re-1])&&qe.nodeType==8;)Re--;for(;Re<r.length;Re++)if(qe=r[Re])if(r[Re]=null,Xe){if(qe==xt)break}else{if(qe.nodeType!=8)break;qe.data.startsWith("$s")&&(xt=So(Xe=qe))}}if(!Xe){for(;u&&u.nodeType==8&&u.nextSibling;)u=u.nextSibling;Xe=u}(p=So(Xe=t.__c.__z||(t.__c.__z=Xe)))?(t.__e=Xe,u=p):t.__e=u,u=u&&u.nextSibling}else r&&r.some(qt);else t.__e=o.__e;t.__k||(t.__k=o.__k||[]),t.__k.some(function(Ae){Ae&&(Ae.__=t)}),ce&&ce.then||Oi(t),(p=o.__c)&&p.__v!=t&&((t.__c=p).__v=t),J.__e(ce,t,o)}}else u=t.__e=Kc(o.__e,t,o,i,a,r,n,h,E,e);return(p=J.diffed)&&p(t),u}function So(e,t){if(e&&e.nodeType==8&&e.data.startsWith("$s"))for(var o=1;e=e.nextSibling;){if(e.nodeType==8){if(e.data.startsWith("$s"))o++;else if(e.data.startsWith("/$s")&&!--o)return e}t&&t.push(e)}}function Oi(e){e&&(e.__c&&(e.__c.__g|=4),e.__k&&e.__k.some(Oi))}function Ui(e,t,o){for(var i=0;i<o.length;)ci(o[i++],o[i++],o[i++]);J.__c&&J.__c(t,e),e.some(function(a){try{e=a.__h,a.__h=[],e.some(function(r){r.call(a)})}catch(r){J.__e(r,a.__v)}})}function Kc(e,t,o,i,a,r,n,u,h,E){var p,T,w,v,R,K,L,X,G=o.props||Io,j=t.props,W=t.type;if(W=="svg"?a="http://www.w3.org/2000/svg":W=="math"?a="http://www.w3.org/1998/Math/MathML":a||(a="http://www.w3.org/1999/xhtml"),r){for(p=0;p<r.length;p++)if((R=r[p])&&(W?R.localName==W:R.nodeType==3)){e=R,r[p]=null;break}}if(!e){if(X=E.ownerDocument||document,!W)return X.createTextNode(j);e=X.createElementNS(a,W,j.is?j:E),u&&(J.__m&&J.__m(t,r),u=!1),r=null}if(W){if(E=W=="template"&&e.content||e,r=W=="textarea"&&j.defaultValue!=null?null:r&&ti.call(E.childNodes),!u&&r)for(G={},p=0;p<e.attributes.length;p++)G[(R=e.attributes[p]).name]=R.value;for(p in G)R=G[p],p=="dangerouslySetInnerHTML"?w=R:p=="children"||(p in j)||p=="value"&&("defaultValue"in j)||p=="checked"&&("defaultChecked"in j)||Lo(e,p,null,R,a);for(p in j)R=j[p],p=="children"?v=R:p=="dangerouslySetInnerHTML"?T=R:p=="value"?K=R:p=="checked"?L=R:u&&typeof R!="function"||G[p]===R||Lo(e,p,R,G[p],a);T?(u||w&&(T.__html==w.__html||T.__html==e.innerHTML)||(e.innerHTML=T.__html),t.__k=[]):(w&&(e.textContent=""),(W=="foreignObject"||a=="http://www.w3.org/1998/Math/MathML"&&zc.test(W))&&(a="http://www.w3.org/1999/xhtml"),Di(E,v,t,o,i,a,r,n,r?r[0]:o.__k&&Wt(o,0),u,h),r&&r.some(qt)),u&&W!="textarea"||(p="value",W=="progress"&&K==null?e.removeAttribute(p):K==null||K===e[p]&&(W!="progress"||K)||Lo(e,p,K,G[p],a),p="checked",L!=null&&L!=e[p]&&Lo(e,p,L,G[p],a))}else G===j||u&&e.data==j||(e.data=j);return e}function ci(e,t,o,i){try{typeof e=="function"?t?t.__x=e(t)||1:i&&(i=i.__c||i.__e)&&(t=i.__x)&&(i.__x=null,typeof t=="function"?t():e(null)):e.current=t}catch(a){J.__e(a,o)}}function ri(e,t,o){var i,a,r,n;if(J.unmount&&J.unmount(e),!(i=e.ref)||i.current&&i.current!=e.__e||ci(i,null,t,e),i=e.__c){if(i.componentWillUnmount)try{i.componentWillUnmount()}catch(u){J.__e(u,t)}i.__P=i.__n=null}if(i=e.__k)for(n=0;n<i.length;n++)i[n]&&ri(i[n],t,typeof e.type!="function"||o&&!e.props.__P);o||((i=e.__c)&&(i=i.__z)&&(a=So(i,r=[]))&&(i==e.__e&&r.some(qt),qt(a),qt(i)),qt(e.__e)),e.__e=e.__c=e.__=null}function Wc(e,t,o){return this.constructor(e,o)}function Uo(e,t){var o,i,a,r;J.__&&J.__(e,t),t.nodeType==9&&(t=t.documentElement),i=(o=e&&32&e.__u)?null:t.__k,t.__k=mo(Bt,{children:[e]}),a=[],r=[],ii(t,t.__k,i||Io,Io,t.namespaceURI,i?null:t.firstChild?ti.call(t.childNodes):null,a,i?i.__e:t.firstChild,o,r),Ui(a,t.__k,r),t.__k.props.children=null}J={__e:function(e,t,o,i){for(var a,r,n;t=t.__;)if((a=t.__c)&&(t=a.__v)&&!(1&a.__g)){a.__g|=4;try{if((n=(r=a.constructor)&&r.getDerivedStateFromError)&&a.setState(r.getDerivedStateFromError(e)),a.componentDidCatch&&(a.componentDidCatch(e,i||{}),n=1),n&&8&a.__g)return void(a.__g|=2)}catch(u){e=u}}throw Do=0,e}},Ci=0,Nc=function(e){return e!=null&&e.constructor===vo},Ht.prototype.setState=function(e,t){var o=this.__s;o&&o!=this.state||(o=this.__s=Kt({},this.state)),typeof e=="function"&&(e=e(Kt({},o),this.props)),e&&(Kt(o,e),this.__v&&(t&&this.__k.push(t),Mi(this)))},Ht.prototype.forceUpdate=function(e){this.__v&&(this.__g|=4,e&&this.__h.push(e),Mi(this))},Ht.prototype.render=Bt,Nt=[],Do=0,Li=function(e,t){return e.__v.__b-t.__v.__b},_o=Symbol(),_i=/(PointerCapture)$|Capture$/i,jo=0,Jo={},Hc=0;var ki,gt,Bi,ai=Object.is,Eo=0,qi=[],Bo=[],rt=J,Xi=rt.__r,Gi=rt.diffed,Ni=rt.__c,Hi=rt.unmount;function ui(e){var t=ki++;rt.__h&&rt.__h(gt,t,Eo||e),Eo=0;var o=gt.__H||(gt.__H={__:[],__h:[]});return o.__[t]||(o.__[t]={})}function $t(e){return Eo=1,Ki(Yi,e)}function Ki(e,t,o){var i,a=ui(2);return a.t=e,a.__c||(a.__=[o?o(t):Yi(void 0,t),function(r){var n=(a.__N||a.__)[0],u=a.t(n,r);ai(n,u)||(a.__N=[u,a.__[1]],a.__c.setState({}))}],a.__c=gt,gt.__f||(gt.__f=!0,gt.shouldComponentUpdate=(i=gt.shouldComponentUpdate,function(r,n,u){var h=this.__H;if(!h)return!0;var E=!1,p=this.props!=r;if(h.__.some(function(w){w.__N&&(E=!0,ai(w.__[0],w.__N[0])||(p=!0))}),i){var T=i.call(this,r,n,u);return E?T||p:T}return!E||p}))),a.__}function ze(e,t){var o=ui(3);!rt.__s&&$i(o.__H,t)&&(o.__P=!0,o.__=e,o.u=t,gt.__H.__h.push(o))}function ve(e){return Eo=5,yo(function(){return{current:e}},[])}function yo(e,t){var o=ui(7);return $i(o.__H,t)&&(o.__=e(),o.__H=t),o.__}function li(e,t){return Eo=8,yo(function(){return e},t)}function Wi(e){for(var t,o=[],i=function(){try{xo(t)}catch(a){e?rt.__e(a,{__:(t=t.__P)&&t.__v}):(t.__c=function(){throw a},o.push(t))}};t=Bo.shift();)i();Bo=o}function $c(){var e;do for(Wi(1);e=qi.shift();){var t=e.__H;if(e.__P&&t)try{t.__h.some(xo),t.__h.some(ni),t.__h=[]}catch(o){t.__h=[],rt.__e(o,e.__v)}}while(Bo.length)}rt.__k=Wi,rt.__r=function(e){Xi&&Xi(e);var t=e.__c,o=t.__H;o&&(gt==t?t.__h=[]:(o.__h.some(xo),o.__h.some(ni)),o.__h=[],o.__.some(function(i){i.__N&&(i.__=i.__N),i.u=i.__N=void 0})),gt=t,ki=0},rt.diffed=function(e){Gi&&Gi(e);var t=e.__c;t&&t.__H&&(t.__H.__h.length&&Vi(qi.push(t)),t.__H.__.some(function(o){o.u&&(o.__H=o.u)})),gt=null},rt.__c=function(e,t){t.some(function(o){try{o.__h.some(xo),o.__h=o.__h.filter(function(i){return!i.__||ni(i)})}catch(i){o.__h=[function(){throw i}]}}),Ni&&Ni(e,t)},rt.unmount=function(e){Hi&&Hi(e);var t,o,i=e.__c;i&&i.__H&&(i.__H.__.some(function(a){try{if(a.__P&&a.__c){if(o===void 0){for(o=e.__;o&&(!o.__c||!o.__c.__P);)o=o.__;o=o&&o.__c}a.__P=o,Vi(Bo.push(a))}else xo(a)}catch(r){t=r}}),i.__H=void 0,t&&rt.__e(t,i.__v))};var zi=typeof requestAnimationFrame=="function";function Yc(e){var t=function(){clearTimeout(o),zi&&cancelAnimationFrame(i),setTimeout(e)},o=setTimeout(t,35),i=zi&&requestAnimationFrame(t)}function Vi(e){e!=1&&Bi==rt.requestAnimationFrame||((Bi=rt.requestAnimationFrame)||Yc)($c)}function xo(e){var t=e.__c;typeof t=="function"&&(e.__c=void 0,t())}function ni(e){e.__c=e.__()}function $i(e,t){return!e||e.length!=t.length||t.some(function(o,i){return!ai(o,e[i])})}function Yi(e,t){return typeof t=="function"?t(e):t}var si=Object.assign;function Qc(e,t){for(var o in e)if(o!="__source"&&e[o]!==t[o])return!0;for(var i in t)if(i!="__source"&&!(i in e))return!0;return!1}var Jc=/^(-|f[lo].*[^se]$|g.{5,}[^ps]$|z|o[pr]|(W.{5})?[lL]i.*(t|mp)$|an|(bo|s).{4}Im|sca|m.{6}[ds]|ta|c.*[st]$|wido|ini|asp|fill|st)/;var jc=Symbol.for("react.forward_ref");function Qi(e){function t(o){var i=si({},o);return delete i.ref,e(i,o.ref||null)}return t.$$typeof=jc,t.render=e,t.prototype.isReactComponent=!0,t.displayName="ForwardRef("+(e.displayName||e.name)+")",t}function to(e,t){function o(a){var r=this.props.ref;return r!=a.ref&&r&&(typeof r=="function"?r(null):r.current=null),t?!t(this.props,a)||r!=a.ref:Qc(this.props,a)}function i(a){return this.shouldComponentUpdate=o,po(e,a)}return i.displayName="Memo("+(e.displayName||e.name)+")",i.prototype.isReactComponent=!0,i.type=e,i}var er=Symbol.for("react.element"),tr=/^(?:accent|alignment|arabic|baseline|cap|clip(?!PathU)|color|dominant|fill|flood|font|glyph(?!R)|horiz|image(?!S)|letter|lighting|marker(?!H|W|U)|overline|paint|pointer|shape|stop|strikethrough|stroke|text(?!L)|transform|underline|unicode|units|v|vector|vert|word|writing|x(?!C))[A-Z]/,or=/[A-Z0-9]/g,ir=typeof document<"u";var cr=function(e){return/fil|che|rad/.test(e)};Ht.prototype.isReactComponent=!0,["componentWillMount","componentWillReceiveProps","componentWillUpdate"].forEach(function(e){Object.defineProperty(Ht.prototype,e,{configurable:!0,get:function(){return this["UNSAFE_"+e]},set:function(t){Object.defineProperty(this,e,{configurable:!0,writable:!0,value:t})}})});var Zi=J.event;J.event=function(e){return Zi&&(e=Zi(e)),e.persist=function(){},e.isPropagationStopped=function(){return this.cancelBubble},e.isDefaultPrevented=function(){return this.defaultPrevented},e.nativeEvent=e};var rr={configurable:!0,get:function(){return this.class}},Pi=J.vnode;J.vnode=function(e){if(typeof e.type=="string")(function(i){var{props:a,type:r}=i,n={},u=r.indexOf("-")==-1;for(var h in a){var E=a[h];if(!(h=="value"&&("defaultValue"in a)&&E==null||ir&&h=="children"&&r=="noscript"||h=="class"||h=="className")){if(h=="style"&&E&&E.constructor==Object){var p=void 0;for(var T in E)typeof E[T]!="number"||Jc.test(T)||(p||(p=E=si({},E)),E[T]+="px")}else if(h=="defaultValue"&&"value"in a&&a.value==null)h="value";else if(h=="download"&&E===!0)E="";else if(h=="translate"&&E==="no")E=!1;else if(h[0]=="o"&&h[1]=="n"){var w=h.toLowerCase();w=="ondoubleclick"?h="ondblclick":w!="onchange"||r!="input"&&r!="textarea"||cr(a.type)?w=="onfocus"?h="onfocusin":w=="onblur"&&(h="onfocusout"):w=h="oninput",w=="oninput"&&n[h=w]&&(h="oninputCapture")}else u&&h!="children"&&tr.test(h)?h=h.replace(or,"-$&").toLowerCase():E===null&&(E=void 0);n[h]=E}}r=="select"&&function(v,R){var K=R.defaultValue!=null?R.defaultValue:R.multiple&&Array.isArray(R.value)?R.value:null;K!=null&&(R.value=oi(v.children).forEach(function(L){L.props.selected=R.multiple?K.indexOf(L.props.value)!=-1:K==L.props.value}))}(a,n),a.class&&!a.className?(n.class=a.class,Object.defineProperty(n,"className",rr)):a.className&&(n.class=n.className=a.className),i.props=n})(e);else if(typeof e.type=="function"&&(("ref"in e.props)&&("prototype"in e.type)&&e.type.prototype.render&&(e.ref=e.props.ref,delete e.props.ref),e.type.defaultProps)){var t=si({},e.props);for(var o in e.type.defaultProps)t[o]===void 0&&(t[o]=e.type.defaultProps[o]);e.props=t}e.ref&&!("ref"in e.props)&&Object.defineProperty(e.props,"ref",{value:e.ref,configurable:!0,writable:!0}),e.$$typeof=er,Pi&&Pi(e)};var nr=Symbol.for("pv"),ur=0;function Ve(e,t,o,i,a,r){t||(t={});var n,u,h=t;if("ref"in h&&typeof e!="function")for(u in h={},t)u=="ref"?n=t[u]:h[u]=t[u];var E={type:e,props:h,key:o,ref:n,__k:null,__:null,__b:0,__e:null,__c:null,constructor:nr,__v:--ur,__i:-1,__u:0};return(a||r)&&(E.__source=a,E.__self=r),J.vnode&&J.vnode(E),E}var lr=1.1,To=3.2,sr=`#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`,fr=`#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform float uRotation;
uniform vec2 uReach;
uniform float uNear;
uniform float uAwake;
uniform vec3 uBackground;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uScale;
uniform float uWobble;
uniform float uGlow;
uniform float uBleed;
uniform float uHighlight;
uniform float uSwirl;
uniform float uOrbit;
uniform vec2 uEcho;
uniform float uReveal;
uniform float uOpacity;
uniform float uTrail;
uniform vec2 uTilt;
out vec4 outColor;

vec3 hash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.11369, 0.13787));
  p3 += dot(p3, p3.yxz + 19.19);
  return -1.0 + 2.0 * fract(vec3(p3.x + p3.y, p3.x + p3.z, p3.y + p3.z) * p3.zyx);
}

float snoise3(vec3 p) {
  const float K1 = 0.333333333;
  const float K2 = 0.166666667;
  vec3 i = floor(p + (p.x + p.y + p.z) * K1);
  vec3 d0 = p - (i - (i.x + i.y + i.z) * K2);
  vec3 e = step(vec3(0.0), d0 - d0.yzx);
  vec3 i1 = e * (1.0 - e.zxy);
  vec3 i2 = 1.0 - e.zxy * (1.0 - e);
  vec3 d1 = d0 - (i1 - K2);
  vec3 d2 = d0 - (i2 - K1);
  vec3 d3 = d0 - 0.5;
  vec4 h = max(0.6 - vec4(dot(d0, d0), dot(d1, d1), dot(d2, d2), dot(d3, d3)), 0.0);
  vec4 n = h * h * h * h * vec4(dot(d0, hash33(i)), dot(d1, hash33(i + i1)), dot(d2, hash33(i + i2)), dot(d3, hash33(i + 1.0)));
  return dot(vec4(31.316), n);
}

float light1(float intensity, float attenuation, float dist) {
  return intensity / (1.0 + dist * attenuation);
}

float light2(float intensity, float attenuation, float dist) {
  return intensity / (1.0 + dist * dist * attenuation);
}

vec4 draw(vec2 uv) {
  float rawLen = length(uv);
  vec2 dir = rawLen > 0.0001 ? uv / rawLen : vec2(1.0, 0.0);
  float reachAmount = length(uReach);
  vec2 reachDir = reachAmount > 0.00001 ? uReach / reachAmount : vec2(1.0, 0.0);
  float facing = exp((dot(dir, reachDir) - 1.0) * 3.2);
  float len = max(rawLen - reachAmount * facing * smoothstep(0.25, 0.65, rawLen), 0.0);
  uv = dir * len;
  float ang = atan(dir.y, dir.x);
  float invLen = len > 0.0 ? 1.0 / len : 0.0;
  float near = facing * uNear;
  float bgLuminance = dot(uBackground, vec3(0.299, 0.587, 0.114));

  float n0 = snoise3(vec3(uv * 0.65, uTime * 0.5)) * 0.5 + 0.5;
  float r0 = mix(0.8 - 0.04 * uWobble, 0.8 + 0.04 * uWobble, n0);
  float d0 = distance(uv, (r0 * invLen) * uv);
  float v0 = light1(1.0, 10.0 / uGlow, d0);
  v0 *= smoothstep(r0 * 1.05, r0, len);
  float reach = max(uBleed, 0.04);
  float innerFade = smoothstep(r0 * (1.0 - 0.2 * reach), r0 * (1.0 - 0.05 * reach), len);
  v0 *= mix(innerFade, 1.0, bgLuminance * 0.7 * min(uBleed, 1.0));
  float body = smoothstep(0.8 - 0.2 * reach, 0.8, len);
  float cl = cos(ang + uSwirl) * 0.5 + 0.5;

  vec2 pos = vec2(cos(uOrbit), sin(uOrbit)) * r0;
  float d = distance(uv, pos);
  vec2 head = vec2(cos(uOrbit), sin(uOrbit));
  float lag = atan(head.x * dir.y - head.y * dir.x, dot(dir, head));
  float trail = uTrail > 0.0 ? smoothstep(0.0, 0.35, lag) * exp(-max(lag, 0.0) * 2.6 / uTrail) : 0.0;
  float v1 = (light2(1.5, 5.0, d) + trail * 0.6) * uHighlight;
  v1 *= light1(1.0, 50.0, d0);
  float band = v0 * smoothstep(1.0, mix(0.6, 1.0, n0 * 0.5), len) * body;
  float heat = pow(clamp(band / 0.82, 0.0, 1.0), 3.0);
  float bloom = light2(1.0, 160.0 / uGlow, max(len - r0, 0.0)) * smoothstep(0.4, 0.0, len - r0) * step(r0, len);

  float v2 = smoothstep(1.0, mix(0.6, 1.0, n0 * 0.5), len);
  float v3 = body;

  vec3 colBase = mix(uColor1, uColor2, cl);
  float fadeAmount = mix(1.0, 0.1, bgLuminance);

  float echoD = abs(len - r0 - uEcho.x);
  float echo = light1(1.0, 60.0, echoD) * smoothstep(0.12, 0.0, echoD) * uEcho.y;

  vec3 darkCol = mix(uColor3, colBase, v0);
  darkCol = (darkCol + v1) * v2 * v3 * (1.0 + uAwake + near * 0.35) + mix(colBase, vec3(1.0), 0.25) * heat * (0.28 + near * 0.3);
  darkCol = clamp(darkCol + colBase * (bloom * 0.1 + echo), 0.0, 1.0);

  vec3 lightCol = (colBase + v1) * mix(1.0, v2 * v3, fadeAmount);
  lightCol = mix(uBackground, lightCol, clamp(v0 + echo, 0.0, 1.0));
  lightCol = mix(lightCol, colBase, clamp(v0, 0.0, 1.0) * clamp(near * 0.4 + uAwake, 0.0, 0.6));
  lightCol = clamp(mix(lightCol, vec3(1.0), clamp(v1 * 0.35, 0.0, 0.6)), 0.0, 1.0);

  vec3 finalCol = mix(darkCol, lightCol, bgLuminance);
  float alpha = max(max(finalCol.r, finalCol.g), finalCol.b);
  return vec4(finalCol / (alpha + 1e-5), alpha);
}

vec2 toPlane(vec2 p, out float hit) {
  float cx = cos(uTilt.x);
  float sx = sin(uTilt.x);
  float cy = cos(uTilt.y);
  float sy = sin(uTilt.y);
  vec3 ex = vec3(cy, 0.0, -sy);
  vec3 ey = vec3(sy * sx, cx, cy * sx);
  vec3 normal = vec3(sy * cx, -sx, cy * cx);
  vec3 origin = vec3(0.0, 0.0, ${To.toFixed(1)});
  vec3 ray = vec3(p, -${To.toFixed(1)});
  float denom = dot(normal, ray);
  float t = -dot(normal, origin) / (abs(denom) > 0.00001 ? denom : -0.00001);
  hit = t > 0.0 ? 1.0 : 0.0;
  vec3 q = origin + ray * t;
  return vec2(dot(q, ex), dot(q, ey));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uResolution * 0.5) / min(uResolution.x, uResolution.y) * 2.0;
  uv *= uScale;
  float hit = 1.0;
  if (abs(uTilt.x) + abs(uTilt.y) > 0.0001) uv = toPlane(uv, hit);

  float s = sin(uRotation);
  float c = cos(uRotation);
  uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y);

  vec4 col = draw(uv);
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  float alpha = clamp(col.a * hit * uReveal * uOpacity + dither, 0.0, 1.0);
  outColor = vec4(col.rgb * alpha * alpha, alpha);
}`,Xt=(e,t,o)=>Math.min(o,Math.max(t,e)),Ji=(e,t,o)=>{let i=e.createShader(t);if(!i)return null;if(e.shaderSource(i,o),e.compileShader(i),e.getShaderParameter(i,e.COMPILE_STATUS))return i;return e.deleteShader(i),null},hr=(e)=>{let t=Ji(e,e.VERTEX_SHADER,sr),o=Ji(e,e.FRAGMENT_SHADER,fr),i=e.createProgram();if(!t||!o||!i)return null;if(e.attachShader(i,t),e.attachShader(i,o),e.bindAttribLocation(i,0,"aPosition"),e.linkProgram(i),e.deleteShader(t),e.deleteShader(o),!e.getProgramParameter(i,e.LINK_STATUS))return e.deleteProgram(i),null;let a={},r=e.getProgramParameter(i,e.ACTIVE_UNIFORMS);for(let n=0;n<r;n++){let u=e.getActiveUniform(i,n);if(u)a[u.name]=e.getUniformLocation(i,u.name)}return{program:i,uniforms:a}},mr=({colors:e=["#9c43fe","#4cc2e9","#101499"],hue:t=0,backgroundColor:o="#000000",size:i=1,glow:a=1,bleed:r=1,wobble:n=1,highlight:u=1,trail:h=1,tiltX:E=0,tiltY:p=0,speed:T=1,hoverIntensity:w=1,rotateOnHover:v=!0,forceHoverState:R=!1,followCursor:K=!0,clickPulse:L=!0,intro:X=!0,opacity:G=1,paused:j=!1,dpr:W,className:ke="",style:at})=>{let nt=ve(null),Xe=ve(null),xt=ve(null),Re=Array.isArray(e)?e:[],qe={colors:[Re[0]??"#9c43fe",Re[1]??Re[0]??"#4cc2e9",Re[2]??"#101499"].map(String),hue:t,backgroundColor:String(o),size:Xt(i,0.1,3),glow:Xt(a,0.1,5),bleed:Xt(r,0,4),wobble:Math.max(0,n),highlight:Math.max(0,u),trail:Math.max(0,h),tiltX:Xt(E,-70,70),tiltY:Xt(p,-70,70),speed:T,hoverIntensity:Math.max(0,w),rotateOnHover:v,forceHoverState:R,followCursor:K,clickPulse:L,intro:X,opacity:Xt(G,0,1),paused:j,dpr:W},te=ve(qe);return te.current=qe,ze(()=>{let ce=nt.current,Ae=Xe.current,C=Ae?.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1});if(!ce||!Ae||!C)return;let je=hr(C);if(!je)return;let V=je.uniforms,m=C.createBuffer(),Tt=C.createVertexArray();C.bindVertexArray(Tt),C.bindBuffer(C.ARRAY_BUFFER,m),C.bufferData(C.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),C.STATIC_DRAW),C.enableVertexAttribArray(0),C.vertexAttribPointer(0,2,C.FLOAT,!1,0,0);let ut=document.createElement("canvas").getContext("2d",{willReadFrequently:!0}),et=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches??!1,re=new Map,Be=(b)=>{if(re.has(b))return re.get(b);let I=[0,0,0];if(ut){ut.clearRect(0,0,1,1),ut.fillStyle="#000000",ut.fillStyle=b,ut.fillRect(0,0,1,1);let[O,$,k,Y]=ut.getImageData(0,0,1,1).data;I=Y?[O/255,$/255,k/255]:[0,0,0]}return re.set(b,I),I},z=(b,I)=>{if(!I)return b;let O=I*Math.PI/180,$=Math.cos(O),k=Math.sin(O),[Y,_,fe]=b,Ne=0.299*Y+0.587*_+0.114*fe,xe=0.596*Y-0.274*_-0.322*fe,Ce=0.211*Y-0.523*_+0.312*fe,Ze=xe*$-Ce*k,Le=xe*k+Ce*$;return[Ne+0.956*Ze+0.621*Le,Ne-0.272*Ze-0.647*Le,Ne-1.106*Ze+1.703*Le]},s={width:1,height:1},c={x:0,y:0,inside:!1},y={time:0,swirl:0,orbit:0,echo:1,rotation:0,hover:0,near:0,reachX:0,reachY:0,reachSpeedX:0,reachSpeedY:0,pulse:0,pulseSpeed:0,kick:te.current.intro&&!et?2.5:0,reveal:te.current.intro&&!et?0:1},Ge=0,De=0,Ke=!0,We=(b,I)=>{let O=te.current,$=Math.min(s.width,s.height),k=1/(O.size*(1+y.pulse)),Y=(b-s.width/2)/$*2*k,_=(s.height/2-I)/$*2*k;if(O.tiltX||O.tiltY){let xe=-O.tiltX*Math.PI/180,Ce=O.tiltY*Math.PI/180,[Ze,Le,$e,Fe]=[Math.cos(xe),Math.sin(xe),Math.cos(Ce),Math.sin(Ce)],tt=[Fe*Ze,-Le,$e*Ze],de=[Y,_,-To],ue=tt[0]*de[0]+tt[1]*de[1]+tt[2]*de[2],_e=-(tt[2]*To)/(Math.abs(ue)>0.00001?ue:-0.00001);if(_e<=0)return[99,99];let N=[de[0]*_e,de[1]*_e,To+de[2]*_e];Y=N[0]*$e-N[2]*Fe,_=N[0]*Fe*Le+N[1]*Ze+N[2]*$e*Le}let fe=Math.sin(y.rotation),Ne=Math.cos(y.rotation);return[Ne*Y-fe*_,fe*Y+Ne*_]},Me=()=>{let b=te.current,[I,O,$]=b.colors.map((fe)=>z(Be(fe),b.hue)),k=y.reveal,Y=k-1,_=1+2.2*Y*Y*Y+1.2*Y*Y;C.viewport(0,0,Ae.width,Ae.height),C.useProgram(je.program),C.bindVertexArray(Tt),C.uniform2f(V.uResolution,Ae.width,Ae.height),C.uniform1f(V.uTime,y.time),C.uniform2f(V.uReach,y.reachX,y.reachY),C.uniform1f(V.uNear,y.near),C.uniform1f(V.uAwake,y.hover*b.hoverIntensity*0.18),C.uniform1f(V.uRotation,y.rotation),C.uniform3fv(V.uBackground,Be(b.backgroundColor)),C.uniform3fv(V.uColor1,I),C.uniform3fv(V.uColor2,O),C.uniform3fv(V.uColor3,$),C.uniform1f(V.uScale,1/(b.size*(1+y.pulse)*(0.62+0.38*_))),C.uniform1f(V.uWobble,b.wobble),C.uniform1f(V.uGlow,b.glow),C.uniform1f(V.uBleed,b.bleed),C.uniform1f(V.uHighlight,b.highlight),C.uniform2f(V.uEcho,y.echo*0.55,y.echo<1?(1-y.echo)*(1-y.echo):0),C.uniform1f(V.uSwirl,y.swirl),C.uniform1f(V.uOrbit,y.orbit),C.uniform1f(V.uReveal,Math.min(1,k/0.55)*Math.min(1,k/0.55)*(3-2*Math.min(1,k/0.55))),C.uniform1f(V.uOpacity,b.opacity),C.uniform1f(V.uTrail,b.trail),C.uniform2f(V.uTilt,-b.tiltX*Math.PI/180,b.tiltY*Math.PI/180),C.drawArrays(C.TRIANGLES,0,3)},Ee=(b)=>{if(Ge=0,!Ke||document.hidden)return;let I=te.current,O=De?Xt((b-De)/1000,0.0005,0.05):0.016666666666666666;if(De=b,I.paused){y.reveal=1,Me(),De=0;return}let $=et?0:1,[k,Y]=We(c.x,c.y),_=Math.hypot(k,Y),fe=c.inside&&$?Xt((1.45-_)/0.4,0,1):0,Ne=fe*fe*(3-2*fe),xe=Ne*Xt((_-0.15)/0.45,0,1),Ce=Ne>0.5,Ze=I.forceHoverState?1:Ne;y.hover+=(Ze-y.hover)*(1-Math.exp(-O/0.16));let Le=0.075*I.hoverIntensity*xe,$e=_>0.0001?k/_*Le:0,Fe=_>0.0001?Y/_*Le:0;y.reachSpeedX+=(70*($e-y.reachX)-7*y.reachSpeedX)*O,y.reachSpeedY+=(70*(Fe-y.reachY)-7*y.reachSpeedY)*O,y.reachX+=y.reachSpeedX*O,y.reachY+=y.reachSpeedY*O,y.near+=(xe*I.hoverIntensity-y.near)*(1-Math.exp(-O/0.12));let tt=O*I.speed*$;if(y.time+=tt,y.swirl+=tt*2*(1+y.kick),y.echo=Math.min(1,y.echo+O/1.2),I.rotateOnHover)y.rotation+=O*0.3*y.hover*$;let de=Math.atan2(Y,k);if(I.followCursor&&Ce&&$){let ue=Math.atan2(Math.sin(de-y.orbit),Math.cos(de-y.orbit));y.orbit+=ue*(1-Math.exp(-O*6))}else y.orbit-=tt;if(y.orbit=Math.atan2(Math.sin(y.orbit),Math.cos(y.orbit)),y.pulseSpeed+=(-170*y.pulse-11*y.pulseSpeed)*O,y.pulse+=y.pulseSpeed*O,y.kick*=Math.exp(-O*2.5),!I.intro||et)y.reveal=1;else if(y.reveal<1)y.reveal=Math.min(1,y.reveal+O/lr);Me(),Ge=requestAnimationFrame(Ee)},Ye=()=>{if(!Ge&&Ke&&!document.hidden)Ge=requestAnimationFrame(Ee)},lt=()=>{let b=te.current,I=Math.max(1,ce.clientWidth),O=Math.max(1,ce.clientHeight),$=Math.min(b.dpr||window.devicePixelRatio||1,2);s.width=I,s.height=O,Ae.width=Math.max(1,Math.round(I*$)),Ae.height=Math.max(1,Math.round(O*$)),Me(),Ye()},Ie=(b)=>{let I=ce.getBoundingClientRect();c.x=b.clientX-I.left,c.y=b.clientY-I.top,c.inside=c.x>=0&&c.y>=0&&c.x<=I.width&&c.y<=I.height},bt=(b)=>{if(Ie(b),!te.current.paused)Ye()},ye=(b)=>{let I=te.current;if(Ie(b),!c.inside||!I.clickPulse||I.paused||et)return;let[O,$]=We(c.x,c.y);if(Math.hypot(O,$)>1)return;y.pulseSpeed+=0.9,y.kick=2.2,y.echo=0,Ye()},be=(b)=>{if(b.pointerType!=="mouse")c.inside=!1},ge=()=>{c.inside=!1},Ft=()=>{De=0,Ye()},Ct=new ResizeObserver(lt);Ct.observe(ce);let pt=new IntersectionObserver((b)=>{if(Ke=b.some((I)=>I.isIntersecting),Ke)De=0,Ye()});pt.observe(ce),window.addEventListener("pointermove",bt,{passive:!0}),window.addEventListener("pointerdown",ye,{passive:!0}),window.addEventListener("pointerup",be,{passive:!0}),window.addEventListener("pointercancel",be,{passive:!0}),document.documentElement.addEventListener("pointerleave",ge),document.addEventListener("visibilitychange",Ft),lt();let ae=te.current.dpr;return xt.current=()=>{let b=te.current;if(b.dpr!==ae){ae=b.dpr,lt();return}if(!Ge)Me();Ye()},()=>{if(cancelAnimationFrame(Ge),xt.current=null,Ct.disconnect(),pt.disconnect(),window.removeEventListener("pointermove",bt),window.removeEventListener("pointerdown",ye),window.removeEventListener("pointerup",be),window.removeEventListener("pointercancel",be),document.documentElement.removeEventListener("pointerleave",ge),document.removeEventListener("visibilitychange",Ft),C.deleteProgram(je.program),C.deleteBuffer(m),C.deleteVertexArray(Tt),!Ae.isConnected)C.getExtension("WEBGL_lose_context")?.loseContext()}},[]),ze(()=>{xt.current?.()}),Ve("div",{ref:nt,className:`orb-container${ke?` ${ke}`:""}`,style:at,children:Ve("canvas",{ref:Xe,className:"orb-canvas","aria-hidden":"true"})})},ji=mr;var ec=8,fi=4,hi=24,tc=1.2,oc=0.7,ic=0.015,vr=2.4,Go=60,bo=100,dr=16,pr=0.78,cc=["#1e3fd8","#f6f8ff","#a5d8ff","#38bdf8"],rc=" =+xX0S8#@",ac='"Geist Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace',xr={horizon:0,pinch:1,rise:2,eclipse:3},Er={none:0,wave:1,burst:2},yr=`#version 300 es
out vec2 vUv;
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  vUv = p;
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,sc=`
float hash12(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
`,Tr=`#version 300 es
precision highp float;
precision highp int;
uniform float uAspect;
uniform float uTime;
uniform int uShape;
uniform vec3 uRamp[8];
uniform int uCount;
uniform float uScale;
uniform float uSoftness;
uniform float uFlow;
uniform vec2 uSeed;
uniform vec4 uTrail[24];
uniform float uRadius;
uniform vec4 uClicks[4];
uniform int uClickEffect;
uniform float uIntro;
uniform float uFrame;
in vec2 vUv;
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outAux;
${sc}
vec2 hash22(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973));
  q += dot(q, q.yzx + 33.33);
  return fract((q.xx + q.yz) * q.zy) * 2.0 - 1.0;
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = dot(hash22(i), f);
  float b = dot(hash22(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
  float c = dot(hash22(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
  float d = dot(hash22(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));
  return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

vec3 labToRgb(vec3 lab) {
  float l = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  l = l * l * l;
  m = m * m * m;
  s = s * s * s;
  return vec3(
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s
  );
}

vec3 encode(vec3 c) {
  c = clamp(c, 0.0, 1.0);
  return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}

vec3 horizon(vec2 p, float time, out float order) {
  float span = 0.5 * max(uAspect, 1.0);
  float x = p.x / span;
  float arch = -0.17 - 0.2 * x * x + 0.02 * sin(time * 0.6);
  float soft = mix(0.05, 0.22, uSoftness);
  float edge = p.y - arch;
  float rim = 0.38 * smoothstep(-soft, 0.42, edge);
  vec2 sun = vec2(0.08 * sin(time * 0.31) * span, 0.58);
  float spread = length((p - sun) / vec2(0.95 * span, 0.75));
  float sky = mix(0.55, 1.0, smoothstep(0.2, 0.95, spread));
  order = clamp(edge * 1.3, 0.0, 1.0);
  return vec3(rim, sky, smoothstep(0.18, 0.62, edge));
}

vec3 pinch(vec2 p, float time, out float order) {
  float span = 0.5 * max(uAspect, 0.75);
  float x = p.x / span;
  float sway = 0.02 * sin(x * 1.7 + time * 0.55);
  float breathe = 1.0 + 0.06 * sin(time * 0.8);
  float width = (0.13 + 0.22 * x * x) * breathe * mix(0.85, 1.2, uSoftness);
  float y = abs(p.y - sway) / width;
  float t = exp(-pow(y, 2.2)) * (0.42 + 0.58 * exp(-x * x * 1.8));
  order = clamp(abs(p.y - sway) * 2.4 + abs(x) * 0.3, 0.0, 1.0);
  return vec3(t, t, 0.0);
}

vec3 rise(vec2 p, float time, out float order) {
  float wide = max(uAspect, 0.9);
  vec2 center = vec2(0.05 * sin(time * 0.45) * wide, -0.7);
  vec2 radius = vec2(0.82 * wide, 0.64 * (1.0 + 0.04 * sin(time * 0.8)));
  float d = length((p - center) / radius);
  float soft = mix(0.6, 1.15, uSoftness);
  float t = clamp(pow(clamp(1.0 - d, 0.0, 1.0), soft) * 1.35, 0.0, 1.0);
  order = clamp((d - 0.2) * 1.3, 0.0, 1.0);
  return vec3(t, t, 0.0);
}

vec3 eclipse(vec2 p, float time, out float order) {
  float fit = min(1.0, uAspect * 1.25);
  float r = 0.23 * fit * (1.0 + 0.015 * sin(time * 0.9));
  float angle = atan(p.y, p.x);
  float rays = noise(vec2(cos(angle), sin(angle)) * 2.2 + time * 0.08) * 0.8 + 0.6;
  float d = length(p) - r;
  float reach = mix(0.07, 0.15, uSoftness) * rays * fit;
  float t = smoothstep(-0.006, 0.006 + 0.02 * uSoftness, d) * exp(-max(d, 0.0) / reach);
  order = clamp(d * 2.0, 0.0, 1.0);
  return vec3(t, t, 0.0);
}

vec4 tone(float t) {
  float x = smoothstep(0.3, 1.0, t) * float(uCount - 1);
  int index = int(floor(x));
  return vec4(mix(uRamp[index], uRamp[min(index + 1, uCount - 1)], fract(x)), smoothstep(0.0, 0.38, t));
}

void main() {
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0);
  float time = uTime;
  vec2 q = p / uScale;
  vec2 warp = vec2(
    noise(q * 1.6 + uSeed + vec2(0.0, time * 0.3)),
    noise(q * 1.6 + uSeed.yx + vec2(4.3, -time * 0.24))
  ) - 0.5;
  q += warp * uFlow * (uShape == 3 ? 0.04 : 0.18);
  float order = 0.0;
  vec3 shape;
  if (uShape == 0) shape = horizon(q, time, order);
  else if (uShape == 1) shape = pinch(q, time, order);
  else if (uShape == 2) shape = rise(q, time, order);
  else shape = eclipse(q, time, order);

  float reveal = clamp((uIntro * 1.45 - order) / 0.45, 0.0, 1.0);
  reveal = reveal * reveal * (3.0 - 2.0 * reveal);

  float scramble = 0.0;
  for (int i = 0; i < 24; i++) {
    vec4 point = uTrail[i];
    if (point.z <= 0.0) continue;
    vec2 d = p - point.xy;
    scramble = max(scramble, point.z * exp(-dot(d, d) / (uRadius * uRadius)));
  }
  for (int i = 0; i < 4; i++) {
    vec4 c = uClicks[i];
    if (c.w <= 0.0) continue;
    float d = length(p - c.xy);
    if (uClickEffect == 1) {
      scramble = max(scramble, exp(-pow((d - c.z * 0.75) / 0.06, 2.0)) * c.w);
    } else if (uClickEffect == 2) {
      float size = 0.08 + 0.22 * (1.0 - exp(-c.z * 5.0));
      scramble = max(scramble, (1.0 - smoothstep(size * 0.6, size, d)) * c.w);
    }
  }
  vec2 t = clamp(shape.xy * mix(0.7, 1.0, reveal), 0.0, 1.0);
  vec4 mixed = mix(tone(t.x), tone(t.y), shape.z);
  vec3 color = encode(labToRgb(mixed.rgb));
  float alpha = mixed.a * reveal;
  float dither = (hash12(gl_FragCoord.xy + uFrame * 13.7) - 0.5) / 255.0;
  outColor = clamp(vec4(color * alpha + dither, alpha + dither), 0.0, 1.0);
  outAux = vec4(reveal, scramble, 0.0, 1.0);
}`,fc=`
uniform sampler2D uField;
uniform sampler2D uAux;
uniform sampler2D uAtlas;
uniform vec2 uResolution;
uniform vec2 uCell;
uniform vec2 uOffset;
uniform vec2 uAtlasGrid;
uniform float uCount;
uniform float uDensity;
uniform float uOpacity;
uniform float uFlicker;
uniform float uDepth;
uniform float uGlyphTime;
uniform float uSeedValue;
uniform float uLight;
${sc}
float sampleGlyph(float index, vec2 local, vec2 coord, float soft) {
  float column = mod(index, uAtlasGrid.x);
  float row = floor(index / uAtlasGrid.x);
  vec2 atlasUv = vec2((column + local.x) / uAtlasGrid.x, (row + 1.0 - local.y) / uAtlasGrid.y);
  vec2 continuous = coord / uAtlasGrid;
  float scale = exp2(soft);
  return textureGrad(uAtlas, atlasUv, dFdx(continuous) * scale, dFdy(continuous) * scale).a;
}

vec4 glyphAt(vec2 px) {
  vec2 coord = (px - uOffset) / uCell;
  vec2 cell = floor(coord);
  vec2 local = coord - cell;
  vec2 uv = clamp(((cell + 0.5) * uCell + uOffset) / uResolution, vec2(0.0), vec2(1.0));
  vec4 field = texture(uField, uv);
  vec4 aux = texture(uAux, uv);
  vec3 visible = uLight > 0.5 ? field.rgb + (1.0 - field.a) : field.rgb;
  float luma = dot(visible, vec3(0.2126, 0.7152, 0.0722));
  float value = uLight > 0.5 ? clamp((1.0 - luma) * 1.5, 0.0, 1.0) : luma;
  float pick = hash12(cell + uSeedValue * 7.31);
  float level = hash12(cell * 1.73 + 4.1 + uSeedValue);
  float tick = floor(uGlyphTime * 9.0 + level * 9.0);
  float wobble = (hash12(cell * 2.31 + tick * 17.7) - 0.5) * uFlicker * 0.4 + (level - 0.5) * 0.1;
  float tone = clamp(pow(value, 0.75) + wobble, 0.0, 1.0);
  float index = floor(tone * (uCount - 1.0) + 0.5);
  float decode = max(aux.g, 1.0 - aux.r);
  if (decode > 0.02) {
    float frame = floor(uGlyphTime * 20.0);
    if (hash12(cell * 3.7 + frame * 5.3) < decode * 1.25) index = 1.0 + floor(hash12(cell + frame * 1.37) * (uCount - 1.0));
  }
  float present = step(pick, uDensity * mix(1.0, 0.3 + tone * 1.1, 0.55));
  float cutoff = smoothstep(0.03, 0.1, value);
  float focus = step(hash12(cell * 0.71 + 9.2 + uSeedValue), uDepth);
  float coverage = sampleGlyph(index, local, coord, focus * 1.2);
  float alpha = uOpacity * present * cutoff * coverage * mix(1.0, 0.35 + 0.65 * level, 0.55) * (1.0 - focus * 0.5);
  if (uLight < 0.5) {
    vec3 light = field.rgb * 0.55 + vec3(0.03) * field.a;
    return vec4(light * alpha, 0.6 * field.a * alpha);
  }
  vec3 ink = visible * 0.8;
  return vec4(ink * alpha, alpha);
}
`,br=`#version 300 es
precision highp float;
uniform float uDownscale;
in vec2 vUv;
out vec4 outColor;
${fc}
void main() {
  outColor = glyphAt(gl_FragCoord.xy * uDownscale);
}`,wr=`#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uStep;
in vec2 vUv;
out vec4 outColor;
void main() {
  vec4 sum = texture(uSource, vUv) * 0.2270270270;
  sum += texture(uSource, vUv + uStep * 1.3846153846) * 0.3162162162;
  sum += texture(uSource, vUv - uStep * 1.3846153846) * 0.3162162162;
  sum += texture(uSource, vUv + uStep * 3.2307692308) * 0.0702702703;
  sum += texture(uSource, vUv - uStep * 3.2307692308) * 0.0702702703;
  outColor = sum;
}`,Fr=`#version 300 es
precision highp float;
uniform sampler2D uHalo;
uniform float uGlow;
uniform float uGradient;
uniform float uGrain;
uniform float uFrame;
in vec2 vUv;
out vec4 outColor;
${fc}
void main() {
  vec4 base = texture(uField, vUv) * uGradient;
  vec4 glyph = glyphAt(gl_FragCoord.xy);
  vec4 halo = texture(uHalo, vUv) * uGlow;
  vec4 color;
  if (uLight < 0.5) {
    color = base + glyph + halo;
  } else {
    color = glyph + base * (1.0 - glyph.a);
    color += halo * 0.6 * (1.0 - color.a);
  }
  float grain = (hash12(gl_FragCoord.xy + uFrame * vec2(17.0, 59.0)) + hash12(gl_FragCoord.xy * 1.31 + uFrame * 7.0) - 1.0) * uGrain;
  float body = clamp(color.a, 0.0, 1.0);
  color.rgb += grain * (0.25 + body) * 0.5;
  color.a = clamp(color.a, 0.0, 1.0);
  color.rgb = clamp(color.rgb, 0.0, color.a);
  outColor = color;
}`,wt=(e,t,o)=>Math.min(o,Math.max(t,e)),mi=(e)=>e<=0.04045?e/12.92:((e+0.055)/1.055)**2.4,Rr=([e,t,o])=>{let i=mi(e),a=mi(t),r=mi(o),n=Math.cbrt(0.4122214708*i+0.5363325363*a+0.0514459929*r),u=Math.cbrt(0.2119034982*i+0.6806995451*a+0.1073969566*r),h=Math.cbrt(0.0883024619*i+0.2817188376*a+0.6299787005*r);return[0.2104542553*n+0.793617785*u-0.0040720468*h,1.9779984951*n-2.428592205*u+0.4505937099*h,0.0259040371*n+0.7827717662*u-0.808675766*h]},nc=(e,t,o)=>{let i=e.createShader(t);if(!i)return null;return e.shaderSource(i,o),e.compileShader(i),i},Xo=(e,t)=>{let o=nc(e,e.VERTEX_SHADER,yr),i=nc(e,e.FRAGMENT_SHADER,t),a=e.createProgram();if(!o||!i||!a)return null;return e.attachShader(a,o),e.attachShader(a,i),e.linkProgram(a),e.deleteShader(o),e.deleteShader(i),{program:a,uniforms:{}}},uc=(e,t)=>{if(!e.getProgramParameter(t.program,e.LINK_STATUS))return!1;let o=e.getProgramParameter(t.program,e.ACTIVE_UNIFORMS);for(let i=0;i<o;i++){let a=e.getActiveUniform(t.program,i);if(!a)continue;let r=a.name.replace(/\[0\]$/,"");t.uniforms[r]=e.getUniformLocation(t.program,r)}return!0},vi=(e,t)=>{return{textures:Array.from({length:t},()=>{let i=e.createTexture();return e.bindTexture(e.TEXTURE_2D,i),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),i}),framebuffer:e.createFramebuffer(),width:0,height:0}},di=(e,t,o,i)=>{if(t.width===o&&t.height===i)return;t.width=o,t.height=i,e.bindFramebuffer(e.FRAMEBUFFER,t.framebuffer),t.textures.forEach((a,r)=>{e.bindTexture(e.TEXTURE_2D,a),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,o,i,0,e.RGBA,e.UNSIGNED_BYTE,null),e.framebufferTexture2D(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+r,e.TEXTURE_2D,a,0)}),e.bindFramebuffer(e.FRAMEBUFFER,null)},lc=(e,t,o)=>{let i=[...new Set([...t].filter((p)=>p!==`
`&&p!=="\r"))];if(!i.length)i.push(" ");let a=`300 ${Math.round(bo*pr)}px ${o}`,r=Math.min(dr,i.length),n=Math.ceil(i.length/r),u=document.createElement("canvas");u.width=Go*r,u.height=bo*n;let h=u.getContext("2d");if(h)h.font=a,h.textAlign="center",h.textBaseline="middle",h.fillStyle="#fff",i.forEach((p,T)=>{let w=T%r,v=Math.floor(T/r);h.fillText(p,w*Go+Go/2,v*bo+bo/2+3)});let E=e.createTexture();return e.bindTexture(e.TEXTURE_2D,E),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!1),e.texImage2D(e.TEXTURE_2D,0,e.RGBA8,e.RGBA,e.UNSIGNED_BYTE,u),e.generateMipmap(e.TEXTURE_2D),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MIN_FILTER,e.LINEAR_MIPMAP_LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_MAG_FILTER,e.LINEAR),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_S,e.CLAMP_TO_EDGE),e.texParameteri(e.TEXTURE_2D,e.TEXTURE_WRAP_T,e.CLAMP_TO_EDGE),{texture:E,count:i.length,grid:[r,n]}},Ar=({colors:e=cc,shape:t="horizon",characters:o=rc,cellSize:i=18,density:a=0.8,glyphOpacity:r=0.85,glow:n=0.2,depthOfField:u=0,flicker:h=0.2,softness:E=0.5,scale:p=1,flow:T=0.5,speed:w=1,gradientOpacity:v=0.9,grain:R=0.08,variation:K=0,mouseInteraction:L=!0,scrambleRadius:X=0.1,clickEffect:G="wave",intro:j=!0,lightMode:W=!1,fontFamily:ke=ac,dpr:at,className:nt="",style:Xe,...xt})=>{let Re=ve(null),qe=ve(null),te=ve(null),ce=(Array.isArray(e)&&e.length?e:cc).slice(0,ec),Ae={colors:ce.length>1?ce:[ce[0],ce[0]],shape:xr[t]??0,characters:o||rc,cellSize:wt(i,6,64),density:wt(a,0,1),glyphOpacity:wt(r,0,1),glow:wt(n,0,2),depthOfField:wt(u,0,1),flicker:wt(h,0,1),softness:wt(E,0,1),scale:wt(p,0.4,2.5),flow:wt(T,0,2),speed:Math.max(0,w),gradientOpacity:wt(v,0,1),grain:wt(R,0,0.4),variation:Math.max(0,K),mouseInteraction:L,scrambleRadius:wt(X,0.02,0.4),clickEffect:Er[G]??1,intro:j,lightMode:W,fontFamily:ke||ac,dpr:at},C=ve(Ae);return C.current=Ae,ze(()=>{let je=Re.current,V=qe.current,m=V?.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1});if(!je||!V||!m)return;let Tt=m.getExtension("KHR_parallel_shader_compile"),ut=Xo(m,Tr),et=Xo(m,br),re=Xo(m,wr),Be=Xo(m,Fr);if(!ut||!et||!re||!Be)return;let z=[ut,et,re,Be];if(!Tt&&!z.every((M)=>uc(m,M))){z.forEach((M)=>m.deleteProgram(M.program));return}let s=m.createVertexArray(),c=vi(m,2),y=vi(m,1),Ge=vi(m,1),De=document.createElement("canvas").getContext("2d",{willReadFrequently:!0}),Ke=new Map,We=(M)=>{let S=String(M),g=Ke.get(S);if(g)return g;let P=[0,0,0];if(De){De.clearRect(0,0,1,1),De.fillStyle="#000000",De.fillStyle=S,De.fillRect(0,0,1,1);let[d,F,U]=De.getImageData(0,0,1,1).data;P=[d/255,F/255,U/255]}return Ke.set(S,P),P},Me=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches??!1,Ee={width:1,height:1,ratio:1},Ye=new Float32Array(ec*3),lt=new Float32Array(fi*4),Ie=[],bt=new Float32Array(hi*4),ye=[],be={x:0,y:0,inside:!1},ge=null,Ft="",Ct="",pt=0,ae=0,b=C.current.intro&&!Me?0:1,I=0,O=0,$=0,k=0,Y=!0,_=!1,fe=!Tt,Ne=()=>!Tt||z.every((M)=>m.getProgramParameter(M.program,Tt.COMPLETION_STATUS_KHR)),xe=()=>{if(m.isContextLost())return;if(!fe&&!Ne()){requestAnimationFrame(xe);return}z.forEach((M)=>m.deleteProgram(M.program))},Ce=()=>{let M=C.current,S=`${M.fontFamily}|${M.characters}`;if(S===Ft&&ge)return;if(Ft=S,ge)m.deleteTexture(ge.texture);ge=lc(m,M.characters,M.fontFamily),document.fonts?.load?.(`300 64px ${M.fontFamily}`,M.characters).then(()=>{if(_||Ft!==S)return;if(ge)m.deleteTexture(ge.texture);ge=lc(m,M.characters,M.fontFamily),$e()},()=>{})},Ze=()=>{let M=C.current,S=M.colors.join(",");if(S===Ct)return;Ct=S,M.colors.forEach((g,P)=>Ye.set(Rr(We(g)),P*3))},Le=(M,S,g)=>{if(!ge)return;let P=C.current,d=M.uniforms,F=P.cellSize*Ee.ratio,U=F*(Go/bo);m.activeTexture(m.TEXTURE0),m.bindTexture(m.TEXTURE_2D,c.textures[0]),m.uniform1i(d.uField,0),m.activeTexture(m.TEXTURE1),m.bindTexture(m.TEXTURE_2D,c.textures[1]),m.uniform1i(d.uAux,1),m.activeTexture(m.TEXTURE2),m.bindTexture(m.TEXTURE_2D,ge.texture),m.uniform1i(d.uAtlas,2),m.uniform2f(d.uResolution,S,g),m.uniform2f(d.uCell,U,F),m.uniform2f(d.uOffset,(S-Math.ceil(S/U)*U)/2,(g-Math.ceil(g/F)*F)/2),m.uniform2f(d.uAtlasGrid,ge.grid[0],ge.grid[1]),m.uniform1f(d.uCount,ge.count),m.uniform1f(d.uDensity,P.density),m.uniform1f(d.uOpacity,P.glyphOpacity),m.uniform1f(d.uFlicker,Me?0:P.flicker),m.uniform1f(d.uDepth,P.depthOfField),m.uniform1f(d.uGlyphTime,ae),m.uniform1f(d.uSeedValue,P.variation),m.uniform1f(d.uLight,P.lightMode?1:0)},$e=()=>{if(!fe)return;let M=C.current,S=Ee.width/Ee.height;Ce(),Ze(),m.bindVertexArray(s),m.disable(m.BLEND),m.bindFramebuffer(m.FRAMEBUFFER,c.framebuffer),m.drawBuffers([m.COLOR_ATTACHMENT0,m.COLOR_ATTACHMENT1]),m.viewport(0,0,c.width,c.height),m.useProgram(ut.program);let g=ut.uniforms;m.uniform1f(g.uAspect,S),m.uniform1f(g.uTime,pt),m.uniform1i(g.uShape,M.shape),m.uniform3fv(g.uRamp,Ye),m.uniform1i(g.uCount,M.colors.length),m.uniform1f(g.uScale,M.scale),m.uniform1f(g.uSoftness,M.softness),m.uniform1f(g.uFlow,M.flow),m.uniform2f(g.uSeed,M.variation*3.17,M.variation*1.91),m.uniform4fv(g.uTrail,bt),m.uniform1f(g.uRadius,M.scrambleRadius),m.uniform4fv(g.uClicks,lt),m.uniform1i(g.uClickEffect,M.clickEffect),m.uniform1f(g.uIntro,b),m.uniform1f(g.uFrame,I),m.drawArrays(m.TRIANGLES,0,3);let P=M.glow>0.001;if(P)m.bindFramebuffer(m.FRAMEBUFFER,y.framebuffer),m.drawBuffers([m.COLOR_ATTACHMENT0]),m.viewport(0,0,y.width,y.height),m.useProgram(et.program),Le(et,V.width,V.height),m.uniform1f(et.uniforms.uDownscale,V.width/y.width),m.drawArrays(m.TRIANGLES,0,3),m.useProgram(re.program),m.activeTexture(m.TEXTURE0),m.uniform1i(re.uniforms.uSource,0),m.bindFramebuffer(m.FRAMEBUFFER,Ge.framebuffer),m.bindTexture(m.TEXTURE_2D,y.textures[0]),m.uniform2f(re.uniforms.uStep,1/y.width,0),m.drawArrays(m.TRIANGLES,0,3),m.bindFramebuffer(m.FRAMEBUFFER,y.framebuffer),m.bindTexture(m.TEXTURE_2D,Ge.textures[0]),m.uniform2f(re.uniforms.uStep,0,1/y.height),m.drawArrays(m.TRIANGLES,0,3);m.bindFramebuffer(m.FRAMEBUFFER,null),m.viewport(0,0,V.width,V.height),m.useProgram(Be.program),Le(Be,V.width,V.height);let d=Be.uniforms;m.activeTexture(m.TEXTURE3),m.bindTexture(m.TEXTURE_2D,y.textures[0]),m.uniform1i(d.uHalo,3),m.uniform1f(d.uGlow,P?M.glow:0),m.uniform1f(d.uGradient,M.gradientOpacity),m.uniform1f(d.uGrain,M.grain),m.uniform1f(d.uFrame,I),m.drawArrays(m.TRIANGLES,0,3)},Fe=()=>{let M=C.current;Ee.width=Math.max(1,je.clientWidth),Ee.height=Math.max(1,je.clientHeight),Ee.ratio=Math.min(M.dpr||window.devicePixelRatio||1,2),V.width=Math.max(1,Math.round(Ee.width*Ee.ratio)),V.height=Math.max(1,Math.round(Ee.height*Ee.ratio)),di(m,c,Math.max(1,Math.round(V.width/2)),Math.max(1,Math.round(V.height/2)));let S=Math.max(1,Math.round(V.width/4)),g=Math.max(1,Math.round(V.height/4));di(m,y,S,g),di(m,Ge,S,g),$e(),ue()},tt=(M)=>{ye.forEach((S)=>{S.age+=M});while(ye.length&&ye[ye.length-1].age>oc)ye.pop();for(let S=0;S<hi;S++){let g=ye[S];if(!g){bt[S*4+2]=0;continue}let P=1-g.age/oc;bt.set([g.x,g.y,P*P,0],S*4)}Ie.forEach((S)=>{S.age+=M});while(Ie.length&&Ie[Ie.length-1].age>tc)Ie.pop();for(let S=0;S<fi;S++){let g=Ie[S];if(!g){lt[S*4+3]=0;continue}let P=g.age/tc,d=Math.min(1,g.age/0.08)*(1-P)*(1-P);lt.set([g.x,g.y,g.age,d],S*4)}},de=(M)=>{if($=0,_||!Y||document.hidden)return;if(!fe){if(!m.isContextLost()&&!Ne()){$=requestAnimationFrame(de);return}if(!z.every((d)=>uc(m,d))){St();return}fe=!0}let S=C.current,g=k?wt((M-k)/1000,0.001,0.05):0.016666666666666666;if(k=M,!Me)pt+=g*S.speed*0.5,ae+=g*Math.max(S.speed,0.15);if(b<1)b=Math.min(1,b+g/vr);if(O+=g,!Me&&O>0.041666666666666664)O=0,I=(I+1)%97;if(tt(g),$e(),!Me||b<1||Ie.length>0||ye.length>0)$=requestAnimationFrame(de);else k=0};function ue(){if(!$&&!_&&Y&&!document.hidden)$=requestAnimationFrame(de)}let _e=(M)=>{let S=je.getBoundingClientRect(),g=(M.clientX-S.left)/Math.max(1,S.width),P=1-(M.clientY-S.top)/Math.max(1,S.height),d=S.width/Math.max(1,S.height);be.inside=g>=0&&g<=1&&P>=0&&P<=1,be.x=(g-0.5)*d,be.y=P-0.5},N=(M)=>{_e(M);let S=C.current;if(!be.inside||!S.mouseInteraction||Me)return;let g=ye[0],P=g?Math.hypot(be.x-g.x,be.y-g.y):1/0;if(P<ic)return;if(g&&g.age<0.1){let d=Math.min(6,Math.floor(P/(ic*2)));for(let F=1;F<=d;F++){let U=F/(d+1);ye.unshift({x:g.x+(be.x-g.x)*U,y:g.y+(be.y-g.y)*U,age:0})}}ye.unshift({x:be.x,y:be.y,age:0}),ye.length=Math.min(ye.length,hi),ue()},f=(M)=>{_e(M);let S=C.current;if(!be.inside||!S.clickEffect||Me)return;if(Ie.unshift({x:be.x,y:be.y,age:0}),Ie.length>fi)Ie.pop();ue()},Rt=()=>{k=0,ue()},At=new ResizeObserver(Fe);At.observe(je);let _t=new IntersectionObserver((M)=>{if(Y=M.some((S)=>S.isIntersecting),Y)k=0,ue()});_t.observe(je),window.addEventListener("pointermove",N,{passive:!0}),window.addEventListener("pointerdown",f,{passive:!0}),document.addEventListener("visibilitychange",Rt),Fe(),te.current=ue;let St=()=>{if(_)return;if(_=!0,cancelAnimationFrame($),te.current=null,At.disconnect(),_t.disconnect(),window.removeEventListener("pointermove",N),window.removeEventListener("pointerdown",f),document.removeEventListener("visibilitychange",Rt),[c,y,Ge].forEach((M)=>{M.textures.forEach((S)=>m.deleteTexture(S)),m.deleteFramebuffer(M.framebuffer)}),ge)m.deleteTexture(ge.texture);if(m.deleteVertexArray(s),V.isConnected)xe();else z.forEach((M)=>m.deleteProgram(M.program)),m.getExtension("WEBGL_lose_context")?.loseContext()};return St},[]),ze(()=>{te.current?.()}),Ve("div",{ref:Re,className:`gradient-ascii-container${nt?` ${nt}`:""}`,style:Xe,...xt,children:Ve("canvas",{ref:qe,className:"gradient-ascii-canvas","aria-hidden":"true"})})},hc=Ar;var yc=12,Tc=3,Ho=yc+Tc,wo=128,Mr=`
const vec2 corners[3] = vec2[3](vec2(-1.0, -1.0), vec2(3.0, -1.0), vec2(-1.0, 3.0));
void main() {
  gl_Position = vec4(corners[gl_VertexID], 0.0, 1.0);
}`,gr=`
layout(location = 0) in vec2 aSegment;
uniform mat3 uForward;
uniform vec2 uResolution;
uniform float uUnit;
uniform vec2 uCenter;
uniform vec4 uShape[SLOTS];
uniform vec4 uFrame[SLOTS];
uniform float uReach;
uniform float uSplit;
flat out int vSlot;
out vec2 vPlane;
void main() {
  vec4 shape = uShape[gl_InstanceID];
  vec2 origin = uCenter + uFrame[gl_InstanceID].xy;
  float angle = aSegment.x * 6.2831853;
  vec2 direction = vec2(cos(angle), sin(angle));
  vec3 inner = uForward * vec3(origin + direction * shape.x, 1.0);
  vec3 outer = uForward * vec3(origin + direction * (shape.x + 0.01), 1.0);
  float pixels = length(outer.xy / outer.z - inner.xy / inner.z) * 100.0 * uUnit;
  float band = uReach / max(pixels, 1e-3) + uSplit * shape.x;
  vec2 plane = origin + direction * max(shape.x + aSegment.y * band, 0.0);
  vec3 screen = uForward * vec3(plane, 1.0);
  gl_Position = vec4(screen.xy * (2.0 * uUnit / uResolution), 0.0, screen.z);
  vPlane = plane;
  vSlot = gl_InstanceID;
}`,Cr=`
uniform vec2 uResolution;
uniform vec2 uScale;
uniform float uUnit;
uniform mat3 uInverse;
uniform vec2 uCenter;
uniform int uCount;
uniform vec4 uShape[SLOTS];
uniform vec4 uFrame[SLOTS];
uniform vec4 uTint[SLOTS];
uniform vec4 uHover;
uniform vec2 uBounds;
uniform float uSplit;
uniform float uOpacity;

out vec4 fragColor;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float angleOf(vec2 v) {
  vec2 a = abs(v);
  float t = min(a.x, a.y) / max(max(a.x, a.y), 1e-6);
  float r = t * (0.5 + 0.1738 * (1.0 - t));
  return a.y > a.x ? 1.0 - r : r;
}

float nearness(vec2 plane) {
  vec2 offset = plane - uHover.xy;
  return uHover.z * exp(-dot(offset, offset) * uHover.w);
}

vec3 prismOf(vec3 tint) {
  return mix(tint, vec3(dot(tint, vec3(0.3333))), 0.65) * 0.85;
}

vec4 toneMap(vec3 light) {
  float peak = max(max(light.r, light.g), light.b);
  if (peak <= 0.0) return vec4(0.0);
  float level = 1.0 - exp(-peak);
  vec3 color = mix(light * (level / peak), vec3(level), smoothstep(1.4, 3.6, peak) * 0.4);
  return vec4(color, level);
}
`,Lr=`
uniform vec4 uHalo;
uniform vec3 uRange;

float haloOf(float d) {
  float fall = exp(-d * uHalo.y);
  float tight = fall * fall;
  tight *= tight;
  float window = clamp(1.0 - (d - uRange.x) * uRange.y, 0.0, 1.0);
  return (uHalo.z * tight + uHalo.w * fall) * window * window;
}

void main() {
  vec3 projected = uInverse * vec3((gl_FragCoord.xy * uScale - 0.5 * uResolution) / uUnit, 1.0);
  vec2 plane = projected.xy / projected.z;
  vec2 base = plane - uCenter;
  float reach = length(base);
  if (projected.z <= 0.0 || reach < uBounds.x || reach > uBounds.y) {
    fragColor = vec4(0.0);
    return;
  }
  float boost = 1.0 + 1.6 * nearness(plane);
  float limit = uRange.z + uSplit;
  vec3 light = vec3(0.0);
  float alpha = 0.0;

  for (int i = 0; i < SLOTS; i++) {
    if (i >= uCount) break;
    vec4 shape = uShape[i];
    vec4 frame = uFrame[i];
    vec2 w = base - frame.xy;
    float len = length(w);
    float d = abs(len - shape.x);
    if (d > limit) continue;
    float a = angleOf(vec2(dot(w, frame.zw), frame.z * w.y - frame.w * w.x));
    if (a > shape.w) continue;
    float energy = shape.y * max(exp(-shape.z * a * a * a) - 0.002, 0.0) * boost;
    vec3 tint = uTint[i].rgb;
#ifdef PRISM
    float offset = uSplit * shape.x;
    vec3 halo = vec3(haloOf(abs(len - shape.x - offset)), haloOf(d), haloOf(abs(len - shape.x + offset)));
#else
    vec3 halo = vec3(haloOf(d));
#endif
#ifdef LIGHT
    float layer = clamp(energy * dot(halo, vec3(0.3333)), 0.0, 1.0);
    light = tint * layer + light * (1.0 - layer);
    alpha = layer + alpha * (1.0 - layer);
#else
#ifdef PRISM
    tint = prismOf(tint);
#endif
    light += tint * energy * halo;
#endif
  }
#ifdef LIGHT
  fragColor = vec4(light, alpha);
#elif defined(PACKED)
  fragColor = vec4(1.0 - exp(-light), 1.0);
#else
  fragColor = vec4(light, 1.0);
#endif
}`,_r=`
uniform sampler2D uGlow;
uniform float uGrain;
uniform float uTime;

void main() {
  vec4 glow = texture(uGlow, gl_FragCoord.xy / uResolution);
  float grain = 1.0;
  if (uGrain > 0.0) grain += uGrain * (hash(gl_FragCoord.xy + fract(uTime * 7.31) * 413.0) - 0.5) * 1.8;
  float dither = (hash(gl_FragCoord.xy) - 0.5) / 255.0;
#ifdef LIGHT
  float alpha = clamp(glow.a * grain, 0.0, 1.0);
  if (alpha <= 0.0) {
    fragColor = vec4(0.0);
    return;
  }
  vec3 ink = glow.rgb * grain;
  alpha = clamp(alpha + dither, 0.0, 1.0);
  fragColor = vec4(min(ink, vec3(alpha)), alpha) * uOpacity;
#else
#ifdef PACKED
  vec3 light = -log(1.0 - min(glow.rgb, vec3(0.9995))) * grain;
#else
  vec3 light = glow.rgb * grain;
#endif
  vec4 color = toneMap(light);
  if (color.a <= 0.0) {
    fragColor = vec4(0.0);
    return;
  }
  float alpha = clamp(color.a + dither, 0.0, 1.0);
  fragColor = vec4(min(color.rgb, vec3(alpha)), alpha) * uOpacity;
#endif
}`,Sr=`
flat in int vSlot;
in vec2 vPlane;
uniform float uWidth;

float coverage(float pixels, float halfWidth) {
  return clamp(max(halfWidth, 0.5) - pixels + 0.5, 0.0, 1.0) * min(halfWidth * 2.0, 1.0);
}

void main() {
  vec4 shape = uShape[vSlot];
  vec4 frame = uFrame[vSlot];
  vec4 tint = uTint[vSlot];
  vec2 w = vPlane - uCenter - frame.xy;
  float len = length(w);
  float stretch = 1.0 / max(length(vec2(dFdx(len), dFdy(len))), 1e-6);
  float a = angleOf(vec2(dot(w, frame.zw), frame.z * w.y - frame.w * w.x));
  float near = nearness(vPlane);
  float energy = shape.y * max(exp(-shape.z * a * a * a) - 0.002, 0.0) * (1.0 + 1.6 * near) * step(a, shape.w);
  float halfWidth = uWidth * (1.0 + 0.45 * near) * max(1.0 - a, 0.5) * tint.w;
  float pixels = abs(len - shape.x) * stretch;
#ifdef PRISM
  float offset = uSplit * shape.x;
  vec3 core = vec3(
    coverage(abs(len - shape.x - offset) * stretch, halfWidth),
    coverage(pixels, halfWidth),
    coverage(abs(len - shape.x + offset) * stretch, halfWidth)
  );
#else
  vec3 core = vec3(coverage(pixels, halfWidth));
#endif
#ifdef LIGHT
  float hot = core.g * clamp(1.0 - pixels / max(halfWidth * 0.35, 0.3), 0.0, 1.0);
  float layer = energy * max(max(core.r, core.g), core.b);
  if (layer <= 0.0) discard;
#ifdef PRISM
  vec3 color = clamp(1.0 - (1.0 - tint.rgb) * core * 1.4, 0.0, 1.0);
#else
  vec3 color = tint.rgb;
#endif
  color = mix(color, vec3(1.0), hot * 0.7);
  fragColor = vec4(color * layer, layer) * uOpacity;
#else
#ifdef PRISM
  vec4 color = toneMap(prismOf(tint.rgb) * energy * core * 1.7);
#else
  vec4 color = toneMap(tint.rgb * energy * core * 1.7);
#endif
  if (color.a <= 0.0) discard;
  fragColor = color * uOpacity;
#endif
}`,mc=(e,t)=>["#version 300 es","precision highp float;",`#define SLOTS ${Ho}`,...t.map((o)=>`#define ${o}`),e].join(`
`),Dr={glow:Lr,compose:_r,line:Sr},Ir=["glow","compose","line"],Or=["pulse","ripple","breathe"],Yt=3.45,vc=0.5,dc=2.6,No=1.1,pc=0.9,Lt=(e,t,o)=>Math.min(o,Math.max(t,e)),oo=(e,t,o)=>{let i=Lt((o-e)/(t-e),0,1);return i*i*(3-2*i)},Ur=(e)=>Math.min(oo(0,0.7,e),1-oo(0.5,3.25,e)),xc=(e)=>e<=0.04045?e/12.92:Math.pow((e+0.055)/1.055,2.4),pi=(e)=>{let t=String(e||"").trim(),o=/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(t);if(o){let a=o[1].length===3?o[1].replace(/./g,(r)=>r+r):o[1];return[0,2,4].map((r)=>parseInt(a.slice(r,r+2),16)/255)}let i=/^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/i.exec(t);if(i)return[i[1],i[2],i[3]].map((a)=>Lt(parseFloat(a)/255,0,1));if(typeof document<"u"){let a=document.createElement("canvas").getContext("2d");if(a){a.fillStyle="#000000",a.fillStyle=t;let r=String(a.fillStyle);if(r!=="#000000"||/^(#0{3}|#0{6}|black)$/i.test(t))return pi(r)}}return[0.66,0.33,0.97]},Ec=(e,t,o)=>{let i=e.createShader(t);if(!i)return null;return e.shaderSource(i,o),e.compileShader(i),i},Br=(e,t,o)=>{let i=Ec(e,e.VERTEX_SHADER,t),a=Ec(e,e.FRAGMENT_SHADER,o),r=i&&a?e.createProgram():null;if(!i||!a||!r){if(i)e.deleteShader(i);if(a)e.deleteShader(a);return null}return e.attachShader(r,i),e.attachShader(r,a),e.linkProgram(r),{program:r,vertex:i,fragment:a}},Xr=(e,t)=>{let{program:o,vertex:i,fragment:a}=t,r=e.getProgramParameter(o,e.LINK_STATUS);if(!r&&!e.isContextLost()){let h=[i,a].filter((E)=>!e.getShaderParameter(E,e.COMPILE_STATUS));if(h.length)h.forEach((E)=>console.error(e.getShaderInfoLog(E)));else console.error(e.getProgramInfoLog(o))}if(e.deleteShader(i),e.deleteShader(a),!r)return e.deleteProgram(o),null;let n={},u=e.getProgramParameter(o,e.ACTIVE_UNIFORMS);for(let h=0;h<u;h++){let E=e.getActiveUniform(o,h);if(E)n[E.name.replace(/\[0\]$/,"")]=e.getUniformLocation(o,E.name)}return{program:o,uniforms:n}},Gr=(e)=>{let[t,o,i,a,r,n,u,h,E]=e,p=r*E-n*h,T=n*u-a*E,w=a*h-r*u,v=t*p+o*T+i*w;return[p,i*h-o*E,o*n-i*r,T,t*E-i*u,i*a-t*n,w,o*u-t*h,t*r-o*a].map((R)=>R/v)},Nr=(e,t)=>{let o=e*Math.PI/180,i=t*Math.PI/180,a=Math.cos(o),r=Math.sin(o),n=Math.cos(i),u=Math.sin(i),h=[n,u*r,0,0,a,0,u*a/dc,-r/dc,1];return{forward:h,inverse:Gr(h)}},Hr=(e,t,o)=>{let i=e[6]*t+e[7]*o+e[8];return[(e[0]*t+e[1]*o+e[2])/i,(e[3]*t+e[4]*o+e[5])/i,i]},zr=({color:e="#A855F7",colorTwo:t="#6366F1",ringCount:o=6,motion:i="pulse",speed:a=1,lineThickness:r=2,glow:n=1,baseRadius:u=0.35,radiusStep:h=0.1,expansion:E=0.1,taper:p=1.5,rotation:T=0,spin:w=0,tilt:v=0,dispersion:R=0,grain:K=0,opacity:L=1,followMouse:X=!1,mouseInfluence:G=0.2,hoverScale:j=1.2,hoverIntensity:W=1,parallax:ke=0.05,clickBurst:at=!0,intro:nt=!0,theme:Xe="dark",maxDevicePixelRatio:xt=2,className:Re="",style:qe})=>{let te=ve(null),ce=ve(null),Ae=ve(null),C=ve(0),[je,V]=$t(0),m=Xe==="light",Tt=pi(e),ut=pi(t),et={color:m?Tt:Tt.map(xc),colorTwo:m?ut:ut.map(xc),ringCount:Lt(Math.round(o),1,yc),motion:Or.includes(i)?i:"pulse",speed:Math.max(0,a),lineThickness:Math.max(0.25,r),glow:Lt(n,0,3),baseRadius:Math.max(0.01,u),radiusStep:Math.max(0,h),expansion:E,taper:Math.max(0.5,p),rotation:T*Math.PI/180,spin:w,tilt:Lt(v,-80,80),dispersion:Lt(R,0,1),grain:Lt(K,0,1),opacity:Lt(L,0,1),followMouse:X,mouseInfluence:G,hoverScale:Math.max(0.5,j),hoverIntensity:Math.max(0,W),parallax:ke,clickBurst:at,intro:nt,light:m,maxRatio:Lt(xt,0.5,3)},re=ve(et);return re.current=et,ze(()=>{Ae.current?.()}),ze(()=>{let Be=te.current,z=ce.current;if(!Be||!z)return;cancelAnimationFrame(C.current),C.current=0;let s=z.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:!1,depth:!1,stencil:!1,powerPreference:"default"});if(!s)return;let c=s.getExtension("KHR_parallel_shader_compile"),y=new Map,Ge=(d)=>!c||d.jobs.every((F)=>!F||s.getProgramParameter(F.program,c.COMPLETION_STATUS_KHR)),De=(d)=>{d.programs=d.jobs.map((F)=>F&&Xr(s,F)),d.jobs=[],d.pending=!1},Ke=(d)=>{let F=d.join(","),U=y.get(F);if(!U){if(U={jobs:Ir.map((le)=>Br(s,mc(le==="line"?gr:Mr,d),mc(`${Cr}${Dr[le]}`,d))),programs:[],pending:!0},y.set(F,U),!c)De(U)}return U};if(!c&&Ke([]).programs.includes(null))return;let We=window.matchMedia("(prefers-reduced-motion: reduce)").matches,Me=s.createVertexArray(),Ee=s.createVertexArray(),Ye=s.createBuffer(),lt=new Float32Array((wo+1)*4);for(let d=0;d<=wo;d++)lt.set([d/wo,-1,d/wo,1],d*4);s.bindVertexArray(Ee),s.bindBuffer(s.ARRAY_BUFFER,Ye),s.bufferData(s.ARRAY_BUFFER,lt,s.STATIC_DRAW),s.enableVertexAttribArray(0),s.vertexAttribPointer(0,2,s.FLOAT,!1,0,0),s.bindVertexArray(null);let Ie=s.createTexture(),bt=s.createFramebuffer(),ye={width:0,height:0},be=Boolean(s.getExtension("EXT_color_buffer_float")),ge=new Float32Array(Ho*4),Ft=new Float32Array(Ho*4),Ct=new Float32Array(Ho*4),pt={width:1,height:1,ratio:1,unit:1},ae={x:0,y:0,inside:!1,touch:!1},b={x:0,y:0,vx:0,vy:0,hover:0,hoverVelocity:0},I=[],O=re.current.intro&&re.current.speed>0&&!We&&je===0,$=O?0:1.6,k=0,Y=0,_=0,fe=!0,Ne=document.visibilityState!=="hidden",xe=!1,Ce=null,Ze=re.current,Le=(d)=>{let F=re.current,U=[];if(F.light)U.push("LIGHT");if(F.dispersion>0)U.push("PRISM");if(!be)U.push("PACKED");let oe=Ke(U);if(d&&oe.pending&&Ge(oe))De(oe);if(!oe.pending)Ce=oe,Ze=F;return oe.pending},$e=()=>{let d=re.current,F=Be.getBoundingClientRect(),U=Math.min(window.devicePixelRatio||1,d.maxRatio),oe=Math.max(1,Math.round(F.width*U)),le=Math.max(1,Math.round(F.height*U));if(z.width!==oe||z.height!==le)z.width=oe,z.height=le;Object.assign(pt,{width:oe,height:le,ratio:U,unit:Math.max(1,Math.min(oe,le))});let Et=Math.max(1,Math.ceil(oe/2)),st=Math.max(1,Math.ceil(le/2));if(ye.width===Et&&ye.height===st)return;Object.assign(ye,{width:Et,height:st});let ft=(yt)=>{s.bindTexture(s.TEXTURE_2D,Ie),s.texImage2D(s.TEXTURE_2D,0,yt?s.RGBA16F:s.RGBA8,Et,st,0,s.RGBA,yt?s.HALF_FLOAT:s.UNSIGNED_BYTE,null),s.texParameteri(s.TEXTURE_2D,s.TEXTURE_MIN_FILTER,s.LINEAR),s.texParameteri(s.TEXTURE_2D,s.TEXTURE_MAG_FILTER,s.LINEAR),s.texParameteri(s.TEXTURE_2D,s.TEXTURE_WRAP_S,s.CLAMP_TO_EDGE),s.texParameteri(s.TEXTURE_2D,s.TEXTURE_WRAP_T,s.CLAMP_TO_EDGE),s.bindFramebuffer(s.FRAMEBUFFER,bt),s.framebufferTexture2D(s.FRAMEBUFFER,s.COLOR_ATTACHMENT0,s.TEXTURE_2D,Ie,0);let Pe=s.checkFramebufferStatus(s.FRAMEBUFFER)===s.FRAMEBUFFER_COMPLETE;return s.bindFramebuffer(s.FRAMEBUFFER,null),Pe};if(!ft(be))be=!1,ft(!1)},Fe=(d,F,U)=>{let oe=U>1?F/(U-1):0;if(d.motion==="ripple"){let ft=U*d.radiusStep+d.expansion,yt=Yt*Math.max(1,U)*0.32,Pe=$/yt+F/U,ot=Pe-Math.floor(Pe),Te=$-ot*yt>=-0.0001||!O?oo(0,0.12,ot)*(1-oo(0.62,1,ot)):0,Dt=ot*Math.max(1,U-1);return{radius:d.baseRadius+ot*ft,life:Te,virtual:Dt,mix:ot,opening:1}}if(d.motion==="breathe"){let ft=Math.sin($/4*Math.PI*2-F*0.55),yt=O?oo(F*0.12,F*0.12+0.9,$):1;return{radius:d.baseRadius+F*d.radiusStep+d.expansion*0.5*(1+ft),life:(0.78+0.22*ft)*yt,virtual:F,mix:oe,opening:1}}let le=$-F*vc,Et=(le%Yt+Yt)%Yt,st=O&&le<0?0:Ur(Et);return{radius:d.baseRadius+F*d.radiusStep+(1-Math.pow(1-Et/Yt,2))*d.expansion,life:st,virtual:F,mix:oe,opening:O&&le<Yt?oo(0,0.9,le):1}},tt=()=>{if(!Ce)return;let d=Ze,F=d.ringCount,U=b.hover,oe=We?0:1,le=1+(d.hoverScale-1)*U*oe,Et=b.x*oe,st=b.y*oe,ft=d.tilt-st*d.parallax*260,yt=Et*d.parallax*260,Pe=Nr(ft,yt),ot=d.followMouse?[Et*d.mouseInfluence,st*d.mouseInfluence]:[0,0],zt=d.spin*$*0.6,Te=0,Dt=1/0,Vt=0,eo=0,kt=(B,Q,se,ht,it,It,he,mt)=>{if(Q<=0.002)return;let Mt=10*B*se*se*se;ge.set([B,Q,Mt,Mt>6.2?Math.cbrt(6.2/Mt):2],Te*4),Ft.set([it,It,Math.cos(ht),Math.sin(ht)],Te*4),Ct.set([d.color[0]+(d.colorTwo[0]-d.color[0])*he,d.color[1]+(d.colorTwo[1]-d.color[1])*he,d.color[2]+(d.colorTwo[2]-d.color[2])*he,mt],Te*4),Dt=Math.min(Dt,B),Vt=Math.max(Vt,B),eo=Math.max(eo,Math.hypot(it,It)),Te++};for(let B=0;B<F;B++){let Q=Fe(d,B,F),se=Q.radius*le,ht=Q.life;for(let he of I){let mt=k-he.start,Mt=(he.radius+mt*pc)*le,Gt=Math.pow(Math.max(0,1-mt/No),1.5),Ut=(Mt-se)/0.08;se+=0.04*Math.exp(-Ut*Ut)*Gt,ht=Math.min(1.6,ht+0.9*Math.exp(-Ut*Ut*1.6)*Gt)}let it=Math.pow(d.taper,Q.virtual)/Math.max(0.08,Q.opening),It=d.rotation+zt*(B%2?-1:1)*(1+B*0.15);kt(se,ht,it,It,B*d.parallax*Et,B*d.parallax*st,Q.mix,1)}for(let B of I){let Q=k-B.start,se=Math.pow(Math.max(0,1-Q/No),1.5),ht=(B.radius+Q*pc)*le;kt(ht,1.5*se,0.85,d.rotation,0,0,Lt(Q/No,0,1),1.15)}if(s.bindFramebuffer(s.FRAMEBUFFER,null),s.viewport(0,0,z.width,z.height),s.clearColor(0,0,0,0),s.clear(s.COLOR_BUFFER_BIT),!Te)return;let[uo,lo,so]=Ce.programs;if(!uo||!lo||!so)return;let fo=(d.light?0.3:1)*(1-d.dispersion*0.45),ho=0.012+0.033*d.glow,Co=0.5*Math.min(1,d.glow)*fo,l=0.9*d.glow*fo,x=ho*4.5+0.008,A=d.dispersion*0.03,H=x+A*Vt+eo+0.01,D=d.lineThickness*pt.ratio,ee=D*(1+0.45*d.hoverIntensity)*1.15+1.5,Oe=Hr(Pe.inverse,ae.x,ae.y),Z=(B)=>{let Q=B.uniforms;return s.useProgram(B.program),s.uniform2f(Q.uResolution,z.width,z.height),s.uniform1f(Q.uUnit,pt.unit),s.uniform2f(Q.uCenter,ot[0],ot[1]),s.uniform1i(Q.uCount,Te),s.uniform4fv(Q.uShape,ge),s.uniform4fv(Q.uFrame,Ft),s.uniform4fv(Q.uTint,Ct),s.uniform4f(Q.uHover,Oe[0]-ot[0],Oe[1]-ot[1],U*d.hoverIntensity,33.333333333333336),s.uniform1f(Q.uSplit,A),s.uniform1f(Q.uOpacity,d.opacity),Q};s.bindVertexArray(Me),s.bindFramebuffer(s.FRAMEBUFFER,bt),s.viewport(0,0,ye.width,ye.height),s.clear(s.COLOR_BUFFER_BIT);let ne=Z(uo);s.uniform2f(ne.uScale,z.width/ye.width,z.height/ye.height),s.uniformMatrix3fv(ne.uInverse,!0,Pe.inverse),s.uniform2f(ne.uBounds,Math.max(0,Dt-H),Vt+H),s.uniform4f(ne.uHalo,0,1/ho,Co,l),s.uniform3f(ne.uRange,x*0.45,1/(x*0.55),x),s.drawArrays(s.TRIANGLES,0,3),s.bindFramebuffer(s.FRAMEBUFFER,null),s.viewport(0,0,z.width,z.height);let we=Z(lo);s.activeTexture(s.TEXTURE0),s.bindTexture(s.TEXTURE_2D,Ie),s.uniform1i(we.uGlow,0),s.uniform1f(we.uGrain,d.grain),s.uniform1f(we.uTime,k),s.drawArrays(s.TRIANGLES,0,3);let He=Z(so);if(s.uniformMatrix3fv(He.uForward,!0,Pe.forward),s.uniform1f(He.uReach,ee),s.uniform1f(He.uWidth,D),s.enable(s.BLEND),d.light)s.blendFunc(s.ONE,s.ONE_MINUS_SRC_ALPHA);else s.blendFuncSeparate(s.ONE,s.ONE_MINUS_SRC_COLOR,s.ONE,s.ONE_MINUS_SRC_ALPHA);s.bindVertexArray(Ee),s.drawArraysInstanced(s.TRIANGLE_STRIP,0,(wo+1)*2,Te),s.disable(s.BLEND),s.bindVertexArray(null)},de=(d)=>{if(Y=0,xe)return;let F=Le(!0);if(!Ce){if(_=Math.max(_,d),fe&&Ne)Y=requestAnimationFrame(de);return}let U=re.current,oe=Lt((d-_)/1000||0,0,0.05);if(_=Math.max(_,d),k+=oe,!We)$+=oe*U.speed;let le=ae.inside?ae.x/Math.max(0.000001,pt.width/pt.unit):0,Et=ae.inside?ae.y/Math.max(0.000001,pt.height/pt.unit):0,st=70,ft=2*Math.sqrt(st)*0.9,yt=Math.max(1,Math.ceil(oe/0.004166666666666667)),Pe=oe/yt;for(let Te=0;Te<yt;Te++){b.vx+=(st*(le-b.x)-ft*b.vx)*Pe,b.vy+=(st*(Et-b.y)-ft*b.vy)*Pe,b.x+=b.vx*Pe,b.y+=b.vy*Pe;let Dt=ae.inside?1:0;b.hoverVelocity+=(40*(Dt-b.hover)-2*Math.sqrt(40)*b.hoverVelocity)*Pe,b.hover+=b.hoverVelocity*Pe}for(let Te=I.length-1;Te>=0;Te--)if(k-I[Te].start>No)I.splice(Te,1);if(O&&$>(U.ringCount+2)*vc+Yt)O=!1;tt();let ot=Math.abs(b.vx)+Math.abs(b.vy)+Math.abs(b.hoverVelocity)>0.0001||Math.abs((ae.inside?1:0)-b.hover)>0.001;if((U.speed>0&&!We||ot||I.length>0||O||F)&&fe&&Ne)Y=requestAnimationFrame(de)},ue=()=>{if(Y||xe||!fe||!Ne)return;_=performance.now(),Y=requestAnimationFrame(de)},_e=()=>{$e(),Le(!1),tt(),ue()};Ae.current=_e;let N=(d)=>{let F=Be.getBoundingClientRect(),U=d.clientX>=F.left&&d.clientX<=F.right&&d.clientY>=F.top&&d.clientY<=F.bottom,oe=Math.max(1,Math.min(F.width,F.height));return{x:(d.clientX-F.left-F.width/2)/oe,y:(F.top+F.height/2-d.clientY)/oe,inside:U}},f=(d)=>{if(d.pointerType==="touch"&&!ae.touch)return;let F=N(d);ae.x=F.x,ae.y=F.y,ae.inside=F.inside,ue()},Rt=(d)=>{let F=N(d);if(!F.inside)return;ae.x=F.x,ae.y=F.y,ae.inside=!0,ae.touch=d.pointerType==="touch";let U=re.current;if(U.clickBurst&&!We){if(I.push({start:k,radius:Math.max(0.04,U.baseRadius*0.45)}),I.length>Tc)I.shift()}ue()},At=(d)=>{if(d.pointerType!=="touch")return;ae.touch=!1,ae.inside=!1,ue()},_t=()=>{ae.inside=!1,ue()};window.addEventListener("pointermove",f,{passive:!0}),window.addEventListener("pointerdown",Rt,{passive:!0}),window.addEventListener("pointerup",At,{passive:!0}),window.addEventListener("pointercancel",At,{passive:!0}),document.documentElement.addEventListener("pointerleave",_t);let St=(d)=>{d.preventDefault(),xe=!0,cancelAnimationFrame(Y),Y=0},M=()=>V((d)=>d+1);z.addEventListener("webglcontextlost",St),z.addEventListener("webglcontextrestored",M);let S=new ResizeObserver(_e);S.observe(Be);let g=new IntersectionObserver((d)=>{fe=d.some((F)=>F.isIntersecting),ue()});g.observe(Be);let P=()=>{Ne=document.visibilityState!=="hidden",ue()};return document.addEventListener("visibilitychange",P),$e(),Le(!1),ue(),()=>{if(cancelAnimationFrame(Y),Ae.current=null,S.disconnect(),g.disconnect(),window.removeEventListener("pointermove",f),window.removeEventListener("pointerdown",Rt),window.removeEventListener("pointerup",At),window.removeEventListener("pointercancel",At),document.documentElement.removeEventListener("pointerleave",_t),document.removeEventListener("visibilitychange",P),z.removeEventListener("webglcontextlost",St),z.removeEventListener("webglcontextrestored",M),!s.isContextLost()){s.deleteVertexArray(Me),s.deleteTexture(Ie),s.deleteFramebuffer(bt),s.deleteVertexArray(Ee),s.deleteBuffer(Ye);let F=()=>{if(xe||s.isContextLost())return;if(y.forEach((U,oe)=>{if(U.pending&&!Ge(U))return;U.jobs.forEach((le)=>{if(!le)return;s.deleteShader(le.vertex),s.deleteShader(le.fragment),s.deleteProgram(le.program)}),U.programs.forEach((le)=>le&&s.deleteProgram(le.program)),y.delete(oe)}),y.size)requestAnimationFrame(F)};F()}let d=()=>{if(C.current=0,!z.isConnected&&!s.isContextLost())s.getExtension("WEBGL_lose_context")?.loseContext()};if(z.isConnected)C.current=requestAnimationFrame(d);else d()}},[je]),Ve("div",{ref:te,className:`magic-rings${Re?` ${Re}`:""}`,style:qe,children:Ve("canvas",{ref:ce,className:"magic-rings__canvas","aria-hidden":"true"})})},bc=zr;var Vr=0.32,wc=9,io=0.05,Vo=160,Fo=1.7,Ro=0.45,kr=2.8,qo=4,Fc=4,Mo=256,ko=48,xi=200000,qr=[-0.81,0.58,-0.02],Rc={forward:[0,1],backward:[0,-1],left:[-1,0],right:[1,0]},Kr=["lift","trace","light"],Wr={plus:0,dots:1},$r=1.25,Ko=`
precision highp float;
precision highp int;

uniform float uFrequency;
uniform vec2 uMorph;
uniform sampler2D uSculpt;
uniform float uSculptOn;
uniform vec4 uPulses[${qo}];
uniform vec3 uEye;
uniform vec3 uForward;
uniform vec3 uNear;

uint lattice(ivec2 p) {
  uvec2 q = uvec2(p + 1073741824);
  uint h = q.x * 2654435761u + q.y * 2246822519u;
  h = (h ^ (h >> 15u)) * 739982445u;
  h = (h ^ (h >> 12u)) * 695872825u;
  return h ^ (h >> 15u);
}

float corner(ivec2 c, vec2 f) {
  uint h = lattice(c);
  vec2 g = vec2(float(h & 65535u), float(h >> 16u)) / 32767.5 - 1.0;
  return dot(g, f);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = p - i;
  ivec2 c = ivec2(i);
  vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float a = corner(c, f);
  float b = corner(c + ivec2(1, 0), f - vec2(1.0, 0.0));
  float d = corner(c + ivec2(0, 1), f - vec2(0.0, 1.0));
  float e = corner(c + ivec2(1, 1), f - vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(d, e, u.x), u.y);
}

vec2 octave(vec2 p, vec2 shift) {
  return vec2(1.6 * p.x - 1.2 * p.y, 1.2 * p.x + 1.6 * p.y) + shift;
}

float relief(vec2 t) {
  vec2 p = t * uFrequency;
  vec2 w = vec2(noise(p * 0.42 + uMorph), noise(p * 0.42 - uMorph.yx + vec2(5.2, 1.3)));
  p += w * 0.8;
  float n = noise(p) * 0.55;
  p = octave(p, vec2(7.1, 3.7));
  n += noise(p) * 0.15;
  p = octave(p, vec2(1.9, 8.3));
  n += noise(p) * 0.04;
  float s = log(1.0 + exp(7.0 * (3.0 * n + 0.05))) / 7.0;
  return s * s * 1.4 + 0.1 * n;
}

float swell(vec2 t) {
  float lift = 0.0;
  for (int i = 0; i < ${qo}; i++) {
    vec4 p = uPulses[i];
    if (p.w <= 0.0) continue;
    float x = (length(t - p.xy) - p.z) / (0.28 + p.z * 0.05);
    lift += exp(-x * x) * p.w;
  }
  return lift;
}

vec4 sculpted(vec2 t) {
  return uSculptOn > 0.5 ? textureLod(uSculpt, t / ${ko}.0, 0.0) : vec4(0.0);
}

float settle(vec2 world) {
  float depth = dot(vec3(world.x, 0.0, world.y) - uEye, uForward);
  float x = clamp((depth - uNear.x) / max(uNear.y - uNear.x, 1e-3), 0.0, 1.0);
  return mix(uNear.z, 1.0, x * x * x * (x * (x * 6.0 - 15.0) + 10.0));
}
`,Yr=`#version 300 es
${Ko}
uniform ivec2 uBase;
uniform float uCell;
uniform float uDetail;
layout(location = 0) out vec4 outField;
layout(location = 1) out vec4 outHeight;

void main() {
  vec2 t = vec2(uBase + ivec2(gl_FragCoord.xy)) * uCell;
  vec4 carved = sculpted(t);
  float ring = swell(t);
  float ground = relief(t) + carved.r + ring * 0.14;
  vec2 dp = t * uFrequency * 5.0 + vec2(13.1, 4.7);
  float fine = noise(dp) * 0.6 + noise(octave(dp, vec2(2.3, 6.1))) * 0.3;
  outField = vec4(carved.g, ring, ground, carved.r);
  outHeight = vec4(ground + uDetail * 0.1 * fine, 0.0, 0.0, 1.0);
}`,Zr=(e)=>`#version 300 es
#define BAKED ${e?1:0}
${Ko}
uniform sampler2D uField;
uniform ivec2 uOrigin;
uniform ivec2 uCamCell;
uniform vec2 uCamFrac;
uniform float uCell;
uniform int uStride;
uniform float uHeight;
uniform mat4 uViewProj;
out vec2 vTexel;
out vec2 vTerrain;
out float vDepth;
out float vLift;
out vec3 vNormal;

float ground(vec2 t) {
  return relief(t) + swell(t) * 0.14;
}

void main() {
  ivec2 step = ivec2(gl_VertexID >> 1, gl_InstanceID + (gl_VertexID & 1)) * uStride;
  ivec2 local = uOrigin + step;
  vec2 terrain = vec2(local + uCamCell) * uCell;
  vec2 world = vec2(local) * uCell - uCamFrac;
  float k = settle(world);
#if BAKED
  ivec2 texel = step + 2;
  vec4 c = texelFetch(uField, texel, 0);
  vec4 l = texelFetch(uField, texel - ivec2(1, 0), 0);
  vec4 r = texelFetch(uField, texel + ivec2(1, 0), 0);
  vec4 d = texelFetch(uField, texel - ivec2(0, 1), 0);
  vec4 u = texelFetch(uField, texel + ivec2(0, 1), 0);
  float h = (c.b - c.a) * k + c.a;
  float dx = (l.b - l.a - r.b + r.a) * k + l.a - r.a;
  float dz = (d.b - d.a - u.b + u.a) * k + d.a - u.a;
  vNormal = vec3(dx * uHeight / (2.0 * uCell), 1.0, dz * uHeight / (2.0 * uCell));
  vTexel = vec2(texel) + 0.5;
#else
  float h = ground(terrain) * k;
  float hx = ground(terrain + vec2(0.04, 0.0)) * k;
  float hz = ground(terrain + vec2(0.0, 0.04)) * k;
  vNormal = vec3((h - hx) * uHeight / 0.04, 1.0, (h - hz) * uHeight / 0.04);
  vTexel = vec2(0.0);
#endif
  vec4 clip = uViewProj * vec4(world.x, h * uHeight, world.y, 1.0);
  gl_Position = clip;
  vTerrain = terrain;
  vDepth = clip.w;
  vLift = h * uHeight;
}`,Pr=(e)=>`#version 300 es
#define BAKED ${e?1:0}
${Ko}
uniform sampler2D uField;
uniform highp sampler2D uHeightField;
uniform float uDetail;
uniform float uLines;
uniform float uLineWidth;
uniform float uMajor;
uniform vec3 uColor;
uniform float uBrightness;
uniform vec2 uFade;
uniform vec3 uFocus;
uniform vec4 uHeat;
uniform vec4 uLamp;
uniform vec4 uTrace;
uniform vec3 uSun;
uniform float uRefDepth;
uniform float uReveal;
uniform float uLightMode;
uniform float uOpacity;
uniform vec4 uGlitch[3];
uniform float uGlitchSeed;
uniform float uPixel;
in vec2 vTexel;
in vec2 vTerrain;
in float vDepth;
in float vLift;
in vec3 vNormal;
out vec4 outColor;

float smoother(float x) {
  x = clamp(x, 0.0, 1.0);
  return x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
}

float stroke(float dist, float width, float soft, float density, float crowd) {
  float cover = max(0.0, min(min(width, soft), 0.5 * (width + soft) - dist)) / soft;
  return mix(cover, min(width * density, 1.0) * 0.6, crowd);
}

float sampleHeight(vec2 coord, out vec2 slope) {
  vec2 u = coord - 0.5;
  vec2 i = floor(u + 0.5);
  vec2 f = u - i;
  vec3 wx = vec3(0.5 * (0.5 - f.x) * (0.5 - f.x), 0.75 - f.x * f.x, 0.5 * (0.5 + f.x) * (0.5 + f.x));
  vec3 wy = vec3(0.5 * (0.5 - f.y) * (0.5 - f.y), 0.75 - f.y * f.y, 0.5 * (0.5 + f.y) * (0.5 + f.y));
  vec3 dx = vec3(f.x - 0.5, -2.0 * f.x, 0.5 + f.x);
  vec3 dy = vec3(f.y - 0.5, -2.0 * f.y, 0.5 + f.y);
  ivec2 base = ivec2(i) - 1;
  float total = 0.0;
  slope = vec2(0.0);
  for (int y = 0; y < 3; y++) {
    float a = texelFetch(uHeightField, base + ivec2(0, y), 0).r;
    float b = texelFetch(uHeightField, base + ivec2(1, y), 0).r;
    float c = texelFetch(uHeightField, base + ivec2(2, y), 0).r;
    float row = a * wx.x + b * wx.y + c * wx.z;
    total += row * wy[y];
    slope += vec2((a * dx.x + b * dx.y + c * dx.z) * wy[y], row * dy[y]);
  }
  return total;
}

void main() {
  float py = gl_FragCoord.y / uPixel;
  float shift = 0.0;
  float split = 0.0;
  for (int i = 0; i < 3; i++) {
    if (py >= uGlitch[i].x && py < uGlitch[i].y) {
      shift = uGlitch[i].z * uPixel;
      split = uGlitch[i].w * uPixel;
    }
  }
  vec2 spot = vTerrain - dFdx(vTerrain) * shift;
#if BAKED
  vec2 ex = dFdx(vTexel);
  vec2 ey = dFdy(vTexel);
  vec2 coord = vTexel - ex * shift;
  vec2 slope;
  float h = sampleHeight(coord, slope);
  vec4 field = texture(uField, coord / vec2(textureSize(uField, 0)));
  float trail = field.r;
  float ring = field.g;
  float gx = dot(slope, ex) * uLines;
  float gy = dot(slope, ey) * uLines;
#else
  vec2 dp = spot * uFrequency * 5.0 + vec2(13.1, 4.7);
  float ring = swell(spot);
  float h = relief(spot) + ring * 0.14 + uDetail * 0.1 * (noise(dp) * 0.6 + noise(octave(dp, vec2(2.3, 6.1))) * 0.3);
  float trail = 0.0;
  float gx = dFdx(h) * uLines;
  float gy = dFdy(h) * uLines;
#endif

  float lc = h * uLines + 0.5;
  float density = max(sqrt(gx * gx + gy * gy), 1e-5);
  float dist = abs(fract(lc + 0.5) - 0.5) / density;
  float major = uMajor * (1.0 - step(0.5, mod(floor(lc + 0.5), 5.0)));

  vec2 hd = spot - uHeat.xy;
  float heat = exp(-dot(hd, hd) / (uHeat.z * uHeat.z)) * uHeat.w + trail * 0.6;
  float energy = heat + ring;

  float depth = max(vDepth, 0.01);
  float persp = clamp(sqrt(uRefDepth / depth), 0.6, 1.6);
  float width = uLineWidth * persp * (1.0 + 0.6 * major) * (1.0 + 0.45 * min(energy, 1.5));
  float soft = 1.0 + min(uFocus.y * abs(1.0 - uFocus.x / depth), uFocus.z);
  float crowd = smoothstep(0.3, 0.75, density * max(width, soft));
  float cover = stroke(dist, width, soft, density, crowd);
  vec3 cover3 = vec3(cover);
  if (split > 0.0) {
    float offset = split * density;
    cover3.r = stroke(abs(fract(lc + offset + 0.5) - 0.5) / density, width, soft, density, crowd);
    cover3.b = stroke(abs(fract(lc - offset + 0.5) - 0.5) / density, width, soft, density, crowd);
    vec2 block = floor(vec2(gl_FragCoord.x / (uPixel * 26.0), py / 5.0)) + uGlitchSeed * 71.0;
    float drop = fract(sin(dot(block, vec2(12.9898, 78.233))) * 43758.5453);
    cover3 *= drop > 0.82 ? 0.1 : 1.2;
  }

  vec3 normal = normalize(vNormal);
  float sun = clamp(dot(normal, uSun), 0.0, 1.0);
  vec3 toLamp = uLamp.xyz - vec3(vTerrain.x, vLift, vTerrain.y);
  float lampDistance = length(toLamp);
  float lamp = clamp(dot(normal, toLamp / max(lampDistance, 1e-3)), 0.0, 1.0) * uLamp.w / (1.0 + lampDistance * lampDistance * 0.9);
  float level = mix(0.45, 1.05, smoothstep(0.0, 1.1, h)) * mix(0.35, 1.25, sun * sun) * (1.0 + 0.6 * major);
  level += heat * 1.4 + ring * 3.0 + lamp * 1.2;

  float fade = 1.0 - smoother((depth - uFade.x) / max(uFade.y - uFade.x, 1e-3));
  vec3 light = cover3 * level;

  if (uTrace.y > 0.0) {
    float traceWidth = uLineWidth * persp * 1.8;
    float trace = stroke(abs(h - uTrace.x) * uLines / density, traceWidth, soft, density, crowd);
    vec2 td = spot - uTrace.zw;
    light += trace * uTrace.y * mix(0.35, 1.0, exp(-dot(td, td) / 20.0)) * 2.6;
  }
  light *= fade * uBrightness * uReveal;

  if (uLightMode > 0.5) {
    float ink = (1.0 - exp(-max(max(light.r, light.g), light.b) * 1.8)) * 0.92 * uOpacity;
    outColor = vec4(uColor * ink, ink);
    return;
  }

  vec3 color = 1.0 - exp(-uColor * light * 1.8);
  float top = max(max(color.r, color.g), color.b);
  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5;
  color = max(color + dither / 255.0 * step(0.002, top), 0.0);
  outColor = vec4(color, max(max(color.r, color.g), color.b)) * uOpacity;
}`,Qr=`#version 300 es
${Ko}
uniform ivec2 uOrigin;
uniform ivec2 uCamCell;
uniform vec2 uCamFrac;
uniform float uSpacing;
uniform int uColumns;
uniform float uHeight;
uniform mat4 uViewProj;
uniform vec2 uView;
uniform float uSize;
uniform float uRefDepth;
uniform vec4 uHeat;
uniform float uTime;
uniform vec4 uGlitch[3];
uniform float uPixel;
out vec2 vCorner;
out float vSize;
out float vGlow;
out float vFrame;
out float vDepth;

void main() {
  ivec2 local = uOrigin + ivec2(gl_InstanceID % uColumns, gl_InstanceID / uColumns);
  ivec2 id = local + uCamCell;
  vec2 terrain = vec2(id) * uSpacing;
  vec2 world = vec2(local) * uSpacing - uCamFrac;
  float ring = swell(terrain);
  float h = (relief(terrain) + ring * 0.14) * settle(world) + sculpted(terrain).r;
  vec4 clip = uViewProj * vec4(world.x, h * uHeight + 0.05, world.y, 1.0);
  uint seed = lattice(id + ivec2(911, 377));
  float a = float(seed & 1023u) / 1023.0;
  float b = float((seed >> 10u) & 1023u) / 1023.0;
  vec2 hd = terrain - uHeat.xy;
  float heat = exp(-dot(hd, hd) / (uHeat.z * uHeat.z)) * uHeat.w;
  float blink = step(0.92, a) * (0.5 + 0.5 * sin(uTime * (1.4 + b * 2.2) + b * 40.0));
  float size = uSize * clamp(sqrt(uRefDepth / max(clip.w, 0.01)), 0.6, 1.3) * (1.0 + 0.4 * heat + 0.35 * blink);
  float frame = max(smoothstep(0.55, 0.95, blink), smoothstep(0.3, 0.8, heat));
  vec2 corner = vec2(float(gl_VertexID & 1), float(gl_VertexID >> 1)) * 2.0 - 1.0;
  vec2 offset = corner * (size * (frame > 0.001 ? 2.6 : 1.0) + 1.5);
  float py = (clip.y / clip.w * 0.5 + 0.5) * uView.y / uPixel;
  float shift = 0.0;
  for (int i = 0; i < 3; i++) {
    if (py >= uGlitch[i].x && py < uGlitch[i].y) shift = uGlitch[i].z;
  }
  clip.xy += (offset + vec2(shift * uPixel, 0.0)) / uView * 2.0 * clip.w;
  gl_Position = clip;
  vCorner = offset;
  vSize = size;
  vFrame = frame;
  vGlow = 0.5 + 0.4 * b + blink * 0.9 + heat * 1.8 + ring * 3.0;
  vDepth = clip.w;
}`,Jr=`#version 300 es
precision highp float;
uniform vec3 uColor;
uniform vec2 uFade;
uniform float uReveal;
uniform float uBrightness;
uniform float uLightMode;
uniform float uOpacity;
uniform float uStyle;
uniform float uPixel;
in vec2 vCorner;
in float vSize;
in float vGlow;
in float vFrame;
in float vDepth;
out vec4 outColor;

float smoother(float x) {
  x = clamp(x, 0.0, 1.0);
  return x * x * x * (x * (x * 6.0 - 15.0) + 10.0);
}

void main() {
  vec2 a = abs(vCorner);
  float cover;
  if (uStyle < 0.5) {
    float thick = max(0.6 * uPixel, 0.5);
    float across = clamp(vSize - a.x + 0.5, 0.0, 1.0) * clamp(thick - a.y + 0.5, 0.0, 1.0);
    float down = clamp(vSize - a.y + 0.5, 0.0, 1.0) * clamp(thick - a.x + 0.5, 0.0, 1.0);
    cover = max(across, down);
  } else {
    cover = clamp(vSize * 0.42 - length(vCorner) + 0.5, 0.0, 1.0);
  }
  if (vFrame > 0.001) {
    float edge = vSize * 2.3;
    float reach = edge * 0.45;
    float line = max(0.5 * uPixel, 0.5);
    float sides = clamp(line - abs(a.x - edge) + 0.5, 0.0, 1.0) * clamp(a.y - edge + reach + 0.5, 0.0, 1.0) * clamp(edge + line - a.y + 0.5, 0.0, 1.0);
    float caps = clamp(line - abs(a.y - edge) + 0.5, 0.0, 1.0) * clamp(a.x - edge + reach + 0.5, 0.0, 1.0) * clamp(edge + line - a.x + 0.5, 0.0, 1.0);
    cover = max(cover, max(sides, caps) * vFrame * 0.8);
  }
  float fade = 1.0 - smoother((vDepth - uFade.x) / max(uFade.y - uFade.x, 1e-3));
  float light = cover * vGlow * fade * fade * uReveal * uBrightness;
  if (uLightMode > 0.5) {
    float ink = (1.0 - exp(-light * 1.8)) * 0.92 * uOpacity;
    outColor = vec4(uColor * ink, ink);
    return;
  }
  vec3 color = 1.0 - exp(-uColor * light * 1.8);
  outColor = vec4(color, max(max(color.r, color.g), color.b)) * uOpacity;
}`,Ao=`#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`,jr=`#version 300 es
precision highp float;
uniform sampler2D uPrevious;
uniform vec4 uSegment;
uniform vec4 uBrush;
uniform vec4 uBurst;
uniform vec2 uDecay;
out vec4 outColor;

vec2 wrapped(vec2 d) {
  return d - ${ko}.0 * floor(d / ${ko}.0 + 0.5);
}

void main() {
  vec4 previous = texelFetch(uPrevious, ivec2(gl_FragCoord.xy), 0);
  vec2 t = gl_FragCoord.xy / ${Mo}.0 * ${ko}.0;
  vec2 a = wrapped(t - uSegment.xy);
  vec2 ab = uSegment.zw - uSegment.xy;
  float k = clamp(dot(a, ab) / max(dot(ab, ab), 1e-6), 0.0, 1.0);
  vec2 d = a - ab * k;
  float g = exp(-dot(d, d) / (uBrush.x * uBrush.x)) * uBrush.w;
  float height = previous.r * uDecay.x;
  height += (uBrush.y - height) * g * uBrush.z;
  float heat = previous.g * uDecay.y;
  heat += (1.0 - heat) * g * uBrush.z;
  vec2 b = wrapped(t - uBurst.xy);
  height += uBurst.w * exp(-dot(b, b) / (uBurst.z * uBurst.z));
  outColor = vec4(height, heat, 0.0, 1.0);
}`,ea=`#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uTarget;
uniform vec2 uTexel;
out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uTarget;
  vec4 color = texture(uSource, uv - uTexel);
  color += texture(uSource, uv + uTexel);
  color += texture(uSource, uv + vec2(uTexel.x, -uTexel.y));
  color += texture(uSource, uv + vec2(-uTexel.x, uTexel.y));
  outColor = min(color * 0.25, vec4(1.0));
}`,ta=`#version 300 es
precision highp float;
uniform sampler2D uSource;
uniform vec2 uTarget;
uniform vec2 uStep;
out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uTarget;
  vec4 color = texture(uSource, uv) * 0.181862;
  color += (texture(uSource, uv + uStep * 1.423135) + texture(uSource, uv - uStep * 1.423135)) * 0.284316;
  color += (texture(uSource, uv + uStep * 3.326702) + texture(uSource, uv - uStep * 3.326702)) * 0.106598;
  color += (texture(uSource, uv + uStep * 5.242989) + texture(uSource, uv - uStep * 5.242989)) * 0.018156;
  outColor = color;
}`,oa=`#version 300 es
precision highp float;
uniform sampler2D uBloom0;
uniform sampler2D uBloom1;
uniform sampler2D uBloom2;
uniform sampler2D uBloom3;
uniform vec2 uView;
uniform float uGlow;
uniform float uLightMode;
out vec4 outColor;

void main() {
  vec2 uv = gl_FragCoord.xy / uView;
  vec4 halo = texture(uBloom0, uv) * 0.4;
  halo += texture(uBloom1, uv) * 0.3;
  halo += texture(uBloom2, uv) * 0.2;
  halo += texture(uBloom3, uv) * 0.1;
  if (uLightMode > 0.5) {
    outColor = halo * uGlow * 0.35;
    return;
  }
  vec3 color = halo.rgb * uGlow * 1.6;
  color = color / (1.0 + color);
  outColor = vec4(color, max(max(color.r, color.g), color.b));
}`,Qe=(e,t,o)=>Math.min(o,Math.max(t,e)),Zt=(e)=>{let t=Qe(e,0,1);return t*t*t*(t*(t*6-15)+10)},ia=(e,t)=>{let o=Math.imul(e+1073741824,2654435761)+Math.imul(t+1073741824,2246822519)>>>0;return o=Math.imul(o^o>>>15,739982445)>>>0,o=Math.imul(o^o>>>12,695872825)>>>0,(o^o>>>15)>>>0},zo=(e,t,o,i)=>{let a=ia(e,t);return((a&65535)/32767.5-1)*o+((a>>>16)/32767.5-1)*i},Qt=(e,t)=>{let o=Math.floor(e),i=Math.floor(t),a=e-o,r=t-i,n=a*a*a*(a*(a*6-15)+10),u=r*r*r*(r*(r*6-15)+10),h=zo(o,i,a,r),E=zo(o+1,i,a-1,r),p=zo(o,i+1,a,r-1),T=zo(o+1,i+1,a-1,r-1),w=h+(E-h)*n;return w+(p+(T-p)*n-w)*u},Ac=(e,t,o,i,a)=>{let r=e*o,n=t*o,u=Qt(r*0.42+i,n*0.42+a),h=Qt(r*0.42-a+5.2,n*0.42-i+1.3);r+=u*0.8,n+=h*0.8;let E=Qt(r,n)*0.55,p=1.6*r-1.2*n+7.1,T=1.2*r+1.6*n+3.7;E+=Qt(p,T)*0.15,E+=Qt(1.6*p-1.2*T+1.9,1.2*p+1.6*T+8.3)*0.04;let w=Math.log(1+Math.exp(7*(3*E+0.05)))/7;return w*w*1.4+0.1*E},ca=(e,t,o)=>{let i=e*o*5+13.1,a=t*o*5+4.7;return Qt(i,a)*0.6+Qt(1.6*i-1.2*a+2.3,1.2*i+1.6*a+6.1)*0.3},Mc=(e,t,o)=>{let i=e.createShader(t);if(!i)return null;return e.shaderSource(i,o),e.compileShader(i),i},Pt=(e,t,o)=>{let i=Mc(e,e.VERTEX_SHADER,t),a=Mc(e,e.FRAGMENT_SHADER,o),r=e.createProgram();if(!i||!a||!r)return null;return e.attachShader(r,i),e.attachShader(r,a),e.linkProgram(r),e.deleteShader(i),e.deleteShader(a),{program:r,uniforms:{}}},gc=(e,t)=>{if(!e.getProgramParameter(t.program,e.LINK_STATUS))return!1;let o=e.getProgramParameter(t.program,e.ACTIVE_UNIFORMS);for(let i=0;i<o;i++){let a=e.getActiveUniform(t.program,i);if(a)t.uniforms[a.name.replace(/\[0\]$/,"")]=e.getUniformLocation(t.program,a.name)}return!0},ra=(e)=>{let t=String(e||"#ffffff").replace("#","").trim();if(t.length===3||t.length===4)t=t.slice(0,3).split("").map((i)=>i+i).join("");let o=parseInt(t.slice(0,6),16);if(Number.isNaN(o))return[1,1,1];return[(o>>16&255)/255,(o>>8&255)/255,(o&255)/255]},aa=(e,t)=>{let o=Math.cos(t),i=[Math.sin(e)*o,-Math.sin(t),Math.cos(e)*o],a=[Math.cos(e),0,-Math.sin(e)],r=[i[1]*a[2]-i[2]*a[1],i[2]*a[0]-i[0]*a[2],i[0]*a[1]-i[1]*a[0]];return{f:i,r:a,u:r}},Ei=(e)=>Qe(0.4877/e,Vr,0.6),na=({eye:e,f:t,r:o,u:i},a,r)=>{let n=1/Ei(a),u=1/(io-Vo),h=[o[0],i[0],-t[0],0,o[1],i[1],-t[1],0,o[2],i[2],-t[2],0,-(o[0]*e[0]+o[1]*e[1]+o[2]*e[2]),-(i[0]*e[0]+i[1]*e[1]+i[2]*e[2]),t[0]*e[0]+t[1]*e[1]+t[2]*e[2],1],E=[n/a,0,0,0,0,n,0,0,0,0,(Vo+io)*u,-1,0,0,2*Vo*io*u,0];for(let p=0;p<4;p++)for(let T=0;T<4;T++){let w=0;for(let v=0;v<4;v++)w+=E[v*4+T]*h[p*4+v];r[p*4+T]=w}return r},ua=({color:e="#4f7cff",lineCount:t=22,lineWidth:o=1.2,majorLines:i=!0,elevation:a=1,foreground:r=0.2,scale:n=1,detail:u=0.35,tilt:h=32,speed:E=0.25,direction:p="forward",morph:T=0.2,glow:w=0.6,depthOfField:v=0.4,fog:R=0.35,brightness:K=1,opacity:L=1,mouseInteraction:X=!0,hoverEffect:G="lift",mouseRadius:j=1,mouseStrength:W=0.6,trail:ke=0.3,parallax:at=0.5,clickEffect:nt="pulse",markers:Xe="none",glitch:xt=0,intro:Re=!0,lightMode:qe=!1,dpr:te,className:ce="",style:Ae})=>{let C=ve(null),je=ve(null),V=ve(null),m=ve(0),[Tt,ut]=$t(0),et={color:e,lineCount:Qe(t,2,80),lineWidth:Math.max(0.2,o),majorLines:i,elevation:Qe(a,0,3),foreground:Qe(r,0,1),scale:Qe(n,0.2,5),detail:Qe(u,0,1),tilt:Qe(h,12,90),speed:E,direction:Rc[p]??Rc.forward,morph:Math.max(0,T),glow:Math.max(0,w),depthOfField:Qe(v,0,1),fog:Qe(R,0,1),brightness:Math.max(0,K),opacity:Qe(L,0,1),mouseInteraction:X,hoverEffect:Kr.includes(G)?G:"lift",mouseRadius:Math.max(0.1,j),mouseStrength:Math.max(0,W),trail:Qe(ke,0,1),parallax:Qe(at,0,1),clickEffect:nt,markers:Wr[Xe]??-1,glitch:Qe(xt,0,1),intro:Re,lightMode:qe,dpr:te},re=ve(et);return re.current=et,ze(()=>{let Be=C.current,z=je.current,s=Math.min(re.current.dpr||window.devicePixelRatio||1,2),c=z?.getContext("webgl2",{alpha:!0,premultipliedAlpha:!0,antialias:s<1.5,depth:!0,stencil:!1,powerPreference:"high-performance"});if(!Be||!z||!c)return;cancelAnimationFrame(m.current),m.current=0;let y=c.getExtension("KHR_parallel_shader_compile"),Ge=!!c.getExtension("EXT_color_buffer_float"),De=Pt(c,Zr(Ge),Pr(Ge)),Ke=Ge?Pt(c,Ao,Yr):null,We=Ge?Pt(c,Ao,jr):null,Me=Pt(c,Ao,ea),Ee=Pt(c,Ao,ta),Ye=Pt(c,Ao,oa),lt=Pt(c,Qr,Jr);if(!De||!Me||!Ee||!Ye||!lt)return;let Ie=()=>[De,Ke,We,Me,Ee,Ye,lt].filter(Boolean),bt=()=>!y||Ie().every((l)=>c.getProgramParameter(l.program,y.COMPLETION_STATUS_KHR)),ye=(l)=>{if(!l||gc(c,l))return l;return c.deleteProgram(l.program),null},be=()=>{return Ke=ye(Ke),We=ye(We),[De,Me,Ee,Ye,lt].every((l)=>gc(c,l))};if(!y&&!be()){Ie().forEach((l)=>c.deleteProgram(l.program));return}let ge=(l)=>l.preventDefault(),Ft=()=>ut((l)=>l+1);z.addEventListener("webglcontextlost",ge),z.addEventListener("webglcontextrestored",Ft);let Ct=c.createVertexArray(),pt=Ge?c.RGBA16F:c.RGBA8,ae=(l,x,A,H)=>{let D=c.createTexture();return c.bindTexture(c.TEXTURE_2D,D),c.texStorage2D(c.TEXTURE_2D,1,A,l,x),c.texParameteri(c.TEXTURE_2D,c.TEXTURE_MIN_FILTER,c.LINEAR),c.texParameteri(c.TEXTURE_2D,c.TEXTURE_MAG_FILTER,c.LINEAR),c.texParameteri(c.TEXTURE_2D,c.TEXTURE_WRAP_S,H),c.texParameteri(c.TEXTURE_2D,c.TEXTURE_WRAP_T,H),D},b=()=>({texture:null,framebuffer:c.createFramebuffer(),depth:null,width:0,height:0}),I=(l,x,A,H)=>{if(l.texture&&l.width===x&&l.height===A)return;if(l.texture)c.deleteTexture(l.texture);if(l.texture=ae(x,A,pt,c.CLAMP_TO_EDGE),l.width=x,l.height=A,c.bindFramebuffer(c.FRAMEBUFFER,l.framebuffer),c.framebufferTexture2D(c.FRAMEBUFFER,c.COLOR_ATTACHMENT0,c.TEXTURE_2D,l.texture,0),H){if(!l.depth)l.depth=c.createRenderbuffer();c.bindRenderbuffer(c.RENDERBUFFER,l.depth),c.renderbufferStorage(c.RENDERBUFFER,c.DEPTH_COMPONENT24,x,A),c.framebufferRenderbuffer(c.FRAMEBUFFER,c.DEPTH_ATTACHMENT,c.RENDERBUFFER,l.depth)}},O=b(),$=Array.from({length:Fc},()=>[b(),b()]),k=We?[0,1].map(()=>{let l=ae(Mo,Mo,c.RG16F,c.REPEAT),x=c.createFramebuffer();return c.bindFramebuffer(c.FRAMEBUFFER,x),c.framebufferTexture2D(c.FRAMEBUFFER,c.COLOR_ATTACHMENT0,c.TEXTURE_2D,l,0),c.clearColor(0,0,0,0),c.clear(c.COLOR_BUFFER_BIT),{texture:l,framebuffer:x}}):null,Y=ae(1,1,c.RGBA8,c.REPEAT),_={texture:null,heights:null,framebuffer:c.createFramebuffer(),width:0,height:0},fe=0,Ne=(l,x)=>{if(_.texture&&l<=_.width&&x<=_.height)return;if(_.texture)c.deleteTexture(_.texture);if(_.heights)c.deleteTexture(_.heights);_.width=Math.max(l,Math.ceil(_.width*1.25),64),_.height=Math.max(x,Math.ceil(_.height*1.25),64),_.texture=ae(_.width,_.height,c.RGBA16F,c.CLAMP_TO_EDGE),_.heights=ae(_.width,_.height,c.R32F,c.CLAMP_TO_EDGE),c.bindTexture(c.TEXTURE_2D,_.heights),c.texParameteri(c.TEXTURE_2D,c.TEXTURE_MIN_FILTER,c.NEAREST),c.texParameteri(c.TEXTURE_2D,c.TEXTURE_MAG_FILTER,c.NEAREST),c.bindFramebuffer(c.FRAMEBUFFER,_.framebuffer),c.framebufferTexture2D(c.FRAMEBUFFER,c.COLOR_ATTACHMENT0,c.TEXTURE_2D,_.texture,0),c.framebufferTexture2D(c.FRAMEBUFFER,c.COLOR_ATTACHMENT1,c.TEXTURE_2D,_.heights,0),c.drawBuffers([c.COLOR_ATTACHMENT0,c.COLOR_ATTACHMENT1])},xe=(l,x)=>{c.activeTexture(c.TEXTURE0+l),c.bindTexture(c.TEXTURE_2D,x)},Ce=window.matchMedia?.("(prefers-reduced-motion: reduce)").matches??!1,Ze=new Float32Array(16),Le=new Float32Array(qo*4),$e=new Float32Array(12),Fe={until:0,next:1.5,roll:0,seed:0},tt=7919,de=()=>{return tt=tt*16807%2147483647,(tt-1)/2147483646},ue=[],_e={x:0,y:0,inside:!1},N={width:1,height:1,ratio:1,cell:0.05,cellKey:""},f={intro:re.current.intro&&!Ce?0:1,rise:1,travelX:0,travelZ:0,morph:0,yaw:0,pitch:0,yawVelocity:0,pitchVelocity:0,presence:0,focus:wc,hit:null,brushFrom:null,sculptLife:0,burst:null,level:0,trace:0,clock:0,tilt:re.current.tilt,elevation:re.current.elevation,scale:re.current.scale};f.rise=Zt(f.intro);let Rt=0,At=0,_t=!0,St=0,M=!y,S=!1,g=()=>{let l=Math.min(f.tilt*Math.PI/180+f.pitch,Math.PI/2-0.0001),x=aa(f.yaw,l),A=f.elevation*Fo*f.rise*0.18,H=f.elevation*Fo*f.rise*1.3+0.9,D=Math.max(wc,(H-A)/Math.sin(l));return{...x,distance:D,eye:[-x.f[0]*D,A-x.f[1]*D,-x.f[2]*D]}},P=(l,x,A)=>{let H=N.width/N.height,D=Ei(H),ee=[0,1,2].map((Z)=>l.f[Z]+l.r[Z]*x*D*H+l.u[Z]*A*D),Oe=Math.hypot(ee[0],ee[1],ee[2]);return ee.map((Z)=>Z/Oe)},d=(l,x)=>x[0]*l.f[0]+x[1]*l.f[1]+x[2]*l.f[2],F=(l,x)=>{let A=P(l,0,x);if(A[1]>-0.001)return 1/0;return l.eye[1]/-A[1]*d(l,A)},U=(l,x)=>[F(l,-1)*0.9,l.distance,x.foreground],oe=(l,x,A,H)=>{let D=(A-l.eye[0])*l.f[0]-l.eye[1]*l.f[1]+(H-l.eye[2])*l.f[2];return x[2]+(1-x[2])*Zt((D-x[0])/Math.max(x[1]-x[0],0.001))},le=(l,x,A,H)=>{let D=P(l,A,H),ee=f.elevation*Fo*f.rise,Oe=Ro/f.scale,Z=U(l,x),ne=(B)=>{let Q=l.eye[0]+D[0]*B,se=l.eye[2]+D[2]*B,ht=Ac(f.travelX+Q,f.travelZ+se,Oe,f.morph*0.37,f.morph*0.23);return l.eye[1]+D[1]*B-ht*ee*oe(l,Z,Q,se)},we=io,He=ne(we);for(let B=0;B<200&&we<Vo*0.5;B++){let Q=we+Math.max(0.02,He*0.4),se=ne(Q);if(se<0){let ht=we,it=Q;for(let It=0;It<10;It++){let he=(ht+it)*0.5;if(ne(he)<0)it=he;else ht=he}return{x:f.travelX+l.eye[0]+D[0]*it,y:l.eye[1]+D[1]*it,z:f.travelZ+l.eye[2]+D[2]*it,depth:it*d(l,D)}}we=Q,He=se}return null},Et=(l,x,A)=>{let H=f.elevation*Fo*f.rise*1.7+0.2+x.mouseStrength,D={minX:1/0,maxX:-1/0,minZ:1/0,maxZ:-1/0,near:1/0},ee=(Oe,Z)=>{let ne=l.eye[0]+Oe[0]*Z,we=l.eye[2]+Oe[2]*Z;D.minX=Math.min(D.minX,ne),D.maxX=Math.max(D.maxX,ne),D.minZ=Math.min(D.minZ,we),D.maxZ=Math.max(D.maxZ,we)};for(let Oe of[-1.08,0,1.08])for(let Z of[-1.08,1.08]){let ne=P(l,Oe,Z),we=Math.max(d(l,ne),0.001),He=io,B=A*1.05/we;if(ne[1]<-0.0001)He=Math.max(io,(l.eye[1]-H)/-ne[1]),B=Math.min(B,l.eye[1]/-ne[1]);He=Math.min(He,B),ee(ne,He),ee(ne,B),D.near=Math.min(D.near,He*we)}return D},st=(l,x)=>{let A=Math.floor(f.travelX/x),H=Math.floor(f.travelZ/x),D=f.travelX-A*x,ee=f.travelZ-H*x,Oe=Math.floor((l.minX+D)/x)-2,Z=Math.floor((l.minZ+ee)/x)-2,ne=Qe(Math.ceil((l.maxX+D)/x)+2-Oe,1,4000),we=Qe(Math.ceil((l.maxZ+ee)/x)+2-Z,1,Math.floor(xi*1.5/ne));return{cell:x,camX:A,camZ:H,fracX:D,fracZ:ee,k0:Oe,m0:Z,columns:ne,rows:we}},ft=()=>{if(!M)return;let l=re.current,x=g();na(x,N.width/N.height,Ze);let A=F(x,-1),H=Math.min(F(x,1),x.distance*3.2),D=Math.max(H,A*1.6,x.distance*1.4),ee=D+(A*1.8-D)*l.fog,Oe=ee*0.7+(A*0.7-ee*0.7)*l.fog,Z=Et(x,l,ee),ne=`${N.width}x${N.height}@${N.ratio}|${Math.round(f.tilt/4)}|${Math.round(f.elevation*5)}|${l.fog}`;if(ne!==N.cellKey){N.cellKey=ne;let me=N.height*N.ratio*0.5/Ei(N.width/N.height),ct=Qe(14*Math.max(Z.near,0.5)/me,0.02,0.4),Se=(Z.maxX-Z.minX)*(Z.maxZ-Z.minZ)/(ct*ct);if(Se>xi)ct*=Math.sqrt(Se/xi);N.cell=ct}let we=ra(l.color),He=f.elevation*Fo*f.rise,B=st(Z,N.cell),Q=U(x,l),se=l.markers>=0?st(Z,$r):null,it=(f.hit&&l.mouseInteraction?f.presence:0)*(0.35+0.5*l.mouseStrength),It=l.depthOfField*N.height*0.016,he=Zt(f.intro/0.35),mt=f.hit?f.hit.x:0,Mt=f.hit?f.hit.z:0;if(Le.fill(0),ue.forEach((me,ct)=>{Le.set([me.x,me.z,me.age*4.2,Math.exp(-me.age*1.1)*Zt(me.age/0.08)],ct*4)}),c.bindVertexArray(Ct),Ke){let me=B.columns+7,ct=B.rows+7;Ne(me,ct),c.bindFramebuffer(c.FRAMEBUFFER,_.framebuffer),c.viewport(0,0,me,ct),c.useProgram(Ke.program);let Se=Ke.uniforms;xe(0,k?k[fe].texture:Y),c.uniform1i(Se.uSculpt,0),c.uniform1f(Se.uSculptOn,k?1:0),c.uniform1f(Se.uFrequency,Ro/f.scale),c.uniform2f(Se.uMorph,f.morph*0.37,f.morph*0.23),c.uniform4fv(Se.uPulses,Le),c.uniform2i(Se.uBase,B.k0-2+B.camX,B.m0-2+B.camZ),c.uniform1f(Se.uCell,B.cell),c.uniform1f(Se.uDetail,l.detail),c.disable(c.DEPTH_TEST),c.disable(c.BLEND),c.drawArrays(c.TRIANGLES,0,3)}let Gt=(me,ct,Se,vt)=>{c.viewport(0,0,ct,Se),c.useProgram(De.program);let q=De.uniforms;if(xe(0,Ke?_.texture:Y),c.uniform1i(q.uField,0),xe(1,Ke?_.heights:Y),c.uniform1i(q.uHeightField,1),c.uniform1f(q.uFrequency,Ro/f.scale),c.uniform2f(q.uMorph,f.morph*0.37,f.morph*0.23),c.uniform4fv(q.uPulses,Le),c.uniform2i(q.uOrigin,B.k0,B.m0),c.uniform2i(q.uCamCell,B.camX,B.camZ),c.uniform2f(q.uCamFrac,B.fracX,B.fracZ),c.uniform1f(q.uCell,B.cell),c.uniform1i(q.uStride,vt),c.uniform1f(q.uHeight,He),c.uniform3fv(q.uEye,x.eye),c.uniform3fv(q.uForward,x.f),c.uniform3fv(q.uNear,Q),c.uniform1f(q.uRefDepth,x.distance),c.uniformMatrix4fv(q.uViewProj,!1,Ze),c.uniform1f(q.uDetail,l.detail),c.uniform1f(q.uLines,l.lineCount),c.uniform1f(q.uLineWidth,l.lineWidth*me),c.uniform1f(q.uMajor,l.majorLines?1:0),c.uniform3fv(q.uColor,we),c.uniform1f(q.uBrightness,l.brightness),c.uniform2f(q.uFade,Oe,ee),c.uniform3f(q.uFocus,f.focus,It*me,N.height*0.03*me),c.uniform4f(q.uHeat,mt,Mt,0.9*l.mouseRadius,it),c.uniform4f(q.uLamp,mt,f.hit?f.hit.y+1.4:0,Mt,it),c.uniform4f(q.uTrace,f.level,f.trace,mt,Mt),c.uniform3fv(q.uSun,qr),c.uniform1f(q.uReveal,he),c.uniform1f(q.uLightMode,l.lightMode?1:0),c.uniform1f(q.uOpacity,l.opacity),c.uniform4fv(q.uGlitch,$e),c.uniform1f(q.uGlitchSeed,Fe.seed),c.uniform1f(q.uPixel,me),c.enable(c.DEPTH_TEST),c.depthFunc(c.LESS),c.disable(c.BLEND),c.clearColor(0,0,0,0),c.clearDepth(1),c.clear(c.COLOR_BUFFER_BIT|c.DEPTH_BUFFER_BIT),c.drawArraysInstanced(c.TRIANGLE_STRIP,0,2*(Math.ceil(B.columns/vt)+1),Math.ceil(B.rows/vt)),se){c.useProgram(lt.program);let ie=lt.uniforms;xe(2,k?k[fe].texture:Y),c.uniform1i(ie.uSculpt,2),c.uniform1f(ie.uSculptOn,k?1:0),c.uniform1f(ie.uFrequency,Ro/f.scale),c.uniform2f(ie.uMorph,f.morph*0.37,f.morph*0.23),c.uniform4fv(ie.uPulses,Le),c.uniform3fv(ie.uEye,x.eye),c.uniform3fv(ie.uForward,x.f),c.uniform3fv(ie.uNear,Q),c.uniform2i(ie.uOrigin,se.k0,se.m0),c.uniform2i(ie.uCamCell,se.camX,se.camZ),c.uniform2f(ie.uCamFrac,se.fracX,se.fracZ),c.uniform1f(ie.uSpacing,se.cell),c.uniform1i(ie.uColumns,se.columns+1),c.uniform1f(ie.uHeight,He),c.uniformMatrix4fv(ie.uViewProj,!1,Ze),c.uniform2f(ie.uView,ct,Se),c.uniform1f(ie.uSize,4*me),c.uniform1f(ie.uRefDepth,x.distance),c.uniform4f(ie.uHeat,mt,Mt,1.2*l.mouseRadius,it),c.uniform1f(ie.uTime,f.clock),c.uniform4fv(ie.uGlitch,$e),c.uniform1f(ie.uPixel,me),c.uniform3fv(ie.uColor,we),c.uniform2f(ie.uFade,Oe,ee),c.uniform1f(ie.uReveal,he),c.uniform1f(ie.uBrightness,l.brightness),c.uniform1f(ie.uLightMode,l.lightMode?1:0),c.uniform1f(ie.uOpacity,l.opacity),c.uniform1f(ie.uStyle,l.markers),c.depthFunc(c.LEQUAL),c.depthMask(!1),c.enable(c.BLEND),c.blendFunc(c.ONE,c.ONE_MINUS_SRC_ALPHA),c.drawArraysInstanced(c.TRIANGLE_STRIP,0,4,(se.columns+1)*(se.rows+1)),c.disable(c.BLEND),c.depthMask(!0)}c.disable(c.DEPTH_TEST)},Ut=l.glow>0.001;if(Ut){let me=Math.max(1,Math.round(N.width/2)),ct=Math.max(1,Math.round(N.height/2));I(O,me,ct,!0),$.forEach((vt,q)=>{let ie=Math.max(1,Math.round(N.width/2**(q+2))),Ai=Math.max(1,Math.round(N.height/2**(q+2)));I(vt[0],ie,Ai,!1),I(vt[1],ie,Ai,!1)}),c.bindFramebuffer(c.FRAMEBUFFER,O.framebuffer),Gt(0.5,me,ct,2);let Se=O;$.forEach(([vt,q])=>{c.bindFramebuffer(c.FRAMEBUFFER,vt.framebuffer),c.viewport(0,0,vt.width,vt.height),c.useProgram(Me.program),xe(0,Se.texture),c.uniform1i(Me.uniforms.uSource,0),c.uniform2f(Me.uniforms.uTarget,vt.width,vt.height),c.uniform2f(Me.uniforms.uTexel,1/Se.width,1/Se.height),c.drawArrays(c.TRIANGLES,0,3),c.useProgram(Ee.program),c.uniform1i(Ee.uniforms.uSource,0),c.uniform2f(Ee.uniforms.uTarget,q.width,q.height),c.bindFramebuffer(c.FRAMEBUFFER,q.framebuffer),xe(0,vt.texture),c.uniform2f(Ee.uniforms.uStep,1/vt.width,0),c.drawArrays(c.TRIANGLES,0,3),c.bindFramebuffer(c.FRAMEBUFFER,vt.framebuffer),xe(0,q.texture),c.uniform2f(Ee.uniforms.uStep,0,1/q.height),c.drawArrays(c.TRIANGLES,0,3),Se=vt})}if(c.bindFramebuffer(c.FRAMEBUFFER,null),Gt(N.ratio,z.width,z.height,1),Ut){c.viewport(0,0,z.width,z.height),c.useProgram(Ye.program);let me=Ye.uniforms;if($.forEach(([ct],Se)=>{xe(Se,ct.texture),c.uniform1i(me[`uBloom${Se}`],Se)}),c.uniform2f(me.uView,z.width,z.height),c.uniform1f(me.uGlow,l.glow*he),c.uniform1f(me.uLightMode,l.lightMode?1:0),c.enable(c.BLEND),l.lightMode)c.blendFunc(c.ONE,c.ONE_MINUS_SRC_ALPHA);else c.blendFunc(c.ONE,c.ONE);c.drawArrays(c.TRIANGLES,0,3),c.disable(c.BLEND)}for(let me=Fc;me>=0;me--)xe(me,null)},yt=(l,x)=>{if(!k||!We)return!1;let A=l.mouseInteraction&&l.hoverEffect==="lift"&&f.presence>0.001?f.hit:null,H=f.burst;if(!A&&!H&&f.sculptLife<=0)return!1;let D=f.brushFrom||A,ee=k[fe],Oe=k[1-fe];c.bindFramebuffer(c.FRAMEBUFFER,Oe.framebuffer),c.viewport(0,0,Mo,Mo),c.useProgram(We.program);let Z=We.uniforms;if(xe(0,ee.texture),c.uniform1i(Z.uPrevious,0),A&&D)c.uniform4f(Z.uSegment,D.x,D.z,A.x,A.z);else c.uniform4f(Z.uSegment,0,0,0,0);if(c.uniform4f(Z.uBrush,1.1*l.mouseRadius,0.9*l.mouseStrength,1-Math.exp(-x*7),A?f.presence:0),H){let we=Zt(H.age/0.7);H.age+=x;let He=(Zt(H.age/0.7)-we)*0.9*Math.max(l.mouseStrength,0.3);if(c.uniform4f(Z.uBurst,H.x,H.z,1.6*l.mouseRadius,He),H.age>=0.7)f.burst=null}else c.uniform4f(Z.uBurst,0,0,1,0);let ne=0.25+3*l.trail*l.trail;if(c.uniform2f(Z.uDecay,Math.exp(-x/ne),Math.exp(-x/0.7)),c.disable(c.BLEND),c.drawArrays(c.TRIANGLES,0,3),fe=1-fe,f.brushFrom=A?{x:A.x,z:A.z}:null,A||H)f.sculptLife=ne*6;else f.sculptLife-=x;return!0},Pe=re.current.dpr,ot=()=>{let l=re.current;Pe=l.dpr,N.width=Math.max(1,Be.clientWidth),N.height=Math.max(1,Be.clientHeight),N.ratio=Math.min(l.dpr||window.devicePixelRatio||1,2),z.width=Math.max(1,Math.round(N.width*N.ratio)),z.height=Math.max(1,Math.round(N.height*N.ratio)),ft(),Te()},zt=(l)=>{if(Rt=0,!_t||document.hidden)return;if(!M){if(c.isContextLost())return;if(!bt()){Rt=requestAnimationFrame(zt);return}if(!be()){Co();return}if(!We&&k)k.forEach((he)=>{c.deleteTexture(he.texture),c.deleteFramebuffer(he.framebuffer)}),k=null;M=!0,ft()}let x=re.current;if(x.dpr!==Pe)ot();let A=At?Qe((l-At)/1000,0,0.05):0.016666666666666666;if(At=l,!x.intro||Ce)f.intro=1;else if(f.intro<1)f.intro=Math.min(1,f.intro+A/kr);f.rise=Zt(f.intro);let H=Ce?1:1-Math.exp(-A/0.4);f.tilt+=(x.tilt-f.tilt)*H,f.elevation+=(x.elevation-f.elevation)*H,f.scale=x.scale,f.clock+=A;let D=Ce?0:x.glitch;if(D>0){if(f.clock>=Fe.next&&f.clock>=Fe.until)Fe.until=f.clock+0.1+de()*0.22*(0.5+D),Fe.next=Fe.until+(9-7.4*D)*(0.45+de()*1.1),Fe.roll=0;if(f.clock<Fe.until){if(f.clock>=Fe.roll){$e.fill(0);let he=1+Math.floor(de()*3);for(let mt=0;mt<he;mt++){let Mt=3+de()*de()*N.height*0.14,Gt=de()*N.height,Ut=(de()-0.5)*2*(10+46*D);$e.set([Gt,Gt+Mt,Ut,1+de()*3*D],mt*4)}Fe.seed=de(),Fe.roll=f.clock+0.04+de()*0.05}}else $e.fill(0)}else $e.fill(0);if(!Ce)f.travelX+=x.direction[0]*x.speed*0.8*A,f.travelZ+=x.direction[1]*x.speed*0.8*A,f.morph+=x.morph*0.12*A;let ee=_e.inside&&x.mouseInteraction;f.presence+=((ee?1:0)-f.presence)*(1-Math.exp(-A/(ee?0.18:0.45)));let Oe=_e.x/N.width*2-1,Z=1-_e.y/N.height*2,ne=Ce||!ee?0:x.parallax,we=Oe*ne*0.09,He=-Z*ne*0.045;f.yawVelocity+=(38*(we-f.yaw)-11*f.yawVelocity)*A,f.pitchVelocity+=(38*(He-f.pitch)-11*f.pitchVelocity)*A,f.yaw+=f.yawVelocity*A,f.pitch+=f.pitchVelocity*A;let B=g();if(ee){if(f.hit=le(B,x,Oe,Z),f.hit&&f.brushFrom){if(Math.hypot(f.hit.x-f.brushFrom.x,f.hit.z-f.brushFrom.z)>3*x.mouseRadius)f.brushFrom=null}}else if(f.presence<0.002)f.hit=null,f.brushFrom=null;let Q=f.hit&&x.mouseInteraction&&x.hoverEffect==="trace"?f.presence:0;if(f.hit){let he=Ro/f.scale,mt=Ac(f.hit.x,f.hit.z,he,f.morph*0.37,f.morph*0.23)+x.detail*0.1*ca(f.hit.x,f.hit.z,he);f.level=f.trace<0.01?mt:f.level+(mt-f.level)*(1-Math.exp(-A/0.09))}f.trace+=(Q-f.trace)*(1-Math.exp(-A/0.2));let se=f.hit&&x.depthOfField>0?f.hit.depth:B.distance;f.focus+=(se-f.focus)*(1-Math.exp(-A/0.35));for(let he=ue.length-1;he>=0;he--)if(ue[he].age+=A,ue[he].age>4)ue.splice(he,1);let ht=yt(x,A);ft();let it=Math.abs(x.tilt-f.tilt)>0.01||Math.abs(x.elevation-f.elevation)>0.0001||Math.abs(f.yaw-we)>0.0001||Math.abs(f.pitch-He)>0.0001||Math.abs(f.yawVelocity)>0.0001||Math.abs(f.pitchVelocity)>0.0001||Math.abs(se-f.focus)>0.001||Math.abs(Q-f.trace)>0.001;if(St=!Ce&&(x.speed!==0||x.morph!==0||x.glitch>0||x.markers>=0)||f.intro<1||ue.length>0||ht||it||f.presence>0.001&&f.presence<0.999?0:St+A,St<0.5)Rt=requestAnimationFrame(zt)};function Te(){if(St=0,!Rt&&_t&&!document.hidden)At=0,Rt=requestAnimationFrame(zt)}let Dt=(l)=>{let x=Be.getBoundingClientRect(),A=l.clientX-x.left,H=l.clientY-x.top;return{x:A,y:H,inside:A>=0&&H>=0&&A<=x.width&&H<=x.height}},Vt=(l)=>{let{x,y:A,inside:H}=Dt(l),D=_e.inside;if(_e.inside=H,H)_e.x=x,_e.y=A;if(H||D)Te()},eo=(l)=>{let x=re.current,{x:A,y:H,inside:D}=Dt(l);if(!D)return;if(_e.x=A,_e.y=H,_e.inside=!0,Te(),x.glitch>0&&!Ce)Fe.until=f.clock+0.16,Fe.roll=0;if(!x.mouseInteraction||x.clickEffect!=="pulse"&&x.clickEffect!=="peak")return;let ee=le(g(),x,A/N.width*2-1,1-H/N.height*2);if(!ee)return;if(x.clickEffect==="peak"&&k)f.burst={x:ee.x,z:ee.z,age:0};else if(x.clickEffect==="pulse"){if(ue.length>=qo)ue.shift();ue.push({x:ee.x,z:ee.z,age:0})}},kt=(l)=>{if(l.pointerType!=="touch")return;_e.inside=!1,Te()},uo=()=>{_e.inside=!1,Te()},lo=()=>Te(),so=new ResizeObserver(ot);so.observe(Be);let fo=new IntersectionObserver((l)=>{if(_t=l.some((x)=>x.isIntersecting),_t)Te()});fo.observe(Be),window.addEventListener("pointermove",Vt,{passive:!0}),window.addEventListener("pointerdown",eo,{passive:!0}),window.addEventListener("pointerup",kt,{passive:!0}),window.addEventListener("pointercancel",kt,{passive:!0}),document.documentElement.addEventListener("pointerleave",uo),document.addEventListener("visibilitychange",lo);let ho=()=>{if(c.isContextLost())return;if(!M&&!bt()){requestAnimationFrame(ho);return}Ie().forEach((l)=>c.deleteProgram(l.program))},Co=()=>{if(S)return;if(S=!0,cancelAnimationFrame(Rt),V.current=null,so.disconnect(),fo.disconnect(),window.removeEventListener("pointermove",Vt),window.removeEventListener("pointerdown",eo),window.removeEventListener("pointerup",kt),window.removeEventListener("pointercancel",kt),document.documentElement.removeEventListener("pointerleave",uo),document.removeEventListener("visibilitychange",lo),z.removeEventListener("webglcontextlost",ge),z.removeEventListener("webglcontextrestored",Ft),[O,...$.flat()].forEach((l)=>{if(l.texture)c.deleteTexture(l.texture);if(l.depth)c.deleteRenderbuffer(l.depth);c.deleteFramebuffer(l.framebuffer)}),k?.forEach((l)=>{c.deleteTexture(l.texture),c.deleteFramebuffer(l.framebuffer)}),c.deleteTexture(Y),c.deleteVertexArray(Ct),_.texture)c.deleteTexture(_.texture);if(_.heights)c.deleteTexture(_.heights);c.deleteFramebuffer(_.framebuffer),ho()};return ot(),V.current=Te,()=>{Co();let l=()=>{if(m.current=0,!z.isConnected&&!c.isContextLost())c.getExtension("WEBGL_lose_context")?.loseContext()};if(z.isConnected)m.current=requestAnimationFrame(l);else l()}},[Tt]),ze(()=>{V.current?.()}),Ve("div",{ref:C,className:`topography-container ${ce}`.trim(),style:Ae,children:Ve("canvas",{ref:je,className:"topography-canvas","aria-hidden":"true"})})},Cc=ua;var Lc=`#version 300 es
precision mediump float;

layout(location = 0) in vec4 a_position;

uniform vec2 u_resolution;
uniform float u_pixelRatio;
uniform float u_imageAspectRatio;
uniform float u_originX;
uniform float u_originY;
uniform float u_worldWidth;
uniform float u_worldHeight;
uniform float u_fit;
uniform float u_scale;
uniform float u_rotation;
uniform float u_offsetX;
uniform float u_offsetY;

out vec2 v_objectUV;
out vec2 v_objectBoxSize;
out vec2 v_responsiveUV;
out vec2 v_responsiveBoxGivenSize;
out vec2 v_patternUV;
out vec2 v_patternBoxSize;
out vec2 v_imageUV;

vec3 getBoxSize(float boxRatio, vec2 givenBoxSize) {
  vec2 box = vec2(0.);
  // fit = none
  box.x = boxRatio * min(givenBoxSize.x / boxRatio, givenBoxSize.y);
  float noFitBoxWidth = box.x;
  if (u_fit == 1.) { // fit = contain
    box.x = boxRatio * min(u_resolution.x / boxRatio, u_resolution.y);
  } else if (u_fit == 2.) { // fit = cover
    box.x = boxRatio * max(u_resolution.x / boxRatio, u_resolution.y);
  }
  box.y = box.x / boxRatio;
  return vec3(box, noFitBoxWidth);
}

void main() {
  gl_Position = a_position;

  vec2 uv = gl_Position.xy * .5;
  vec2 boxOrigin = vec2(.5 - u_originX, u_originY - .5);
  vec2 givenBoxSize = vec2(u_worldWidth, u_worldHeight);
  givenBoxSize = max(givenBoxSize, vec2(1.)) * u_pixelRatio;
  float r = u_rotation * 3.14159265358979323846 / 180.;
  mat2 graphicRotation = mat2(cos(r), sin(r), -sin(r), cos(r));
  vec2 graphicOffset = vec2(-u_offsetX, u_offsetY);


  // ===================================================

  float fixedRatio = 1.;
  vec2 fixedRatioBoxGivenSize = vec2(
  (u_worldWidth == 0.) ? u_resolution.x : givenBoxSize.x,
  (u_worldHeight == 0.) ? u_resolution.y : givenBoxSize.y
  );

  v_objectBoxSize = getBoxSize(fixedRatio, fixedRatioBoxGivenSize).xy;
  vec2 objectWorldScale = u_resolution.xy / v_objectBoxSize;

  v_objectUV = uv;
  v_objectUV *= objectWorldScale;
  v_objectUV += boxOrigin * (objectWorldScale - 1.);
  v_objectUV += graphicOffset;
  v_objectUV /= u_scale;
  v_objectUV = graphicRotation * v_objectUV;

  // ===================================================

  v_responsiveBoxGivenSize = vec2(
  (u_worldWidth == 0.) ? u_resolution.x : givenBoxSize.x,
  (u_worldHeight == 0.) ? u_resolution.y : givenBoxSize.y
  );
  float responsiveRatio = v_responsiveBoxGivenSize.x / v_responsiveBoxGivenSize.y;
  vec2 responsiveBoxSize = getBoxSize(responsiveRatio, v_responsiveBoxGivenSize).xy;
  vec2 responsiveBoxScale = u_resolution.xy / responsiveBoxSize;

  #ifdef ADD_HELPERS
  v_responsiveHelperBox = uv;
  v_responsiveHelperBox *= responsiveBoxScale;
  v_responsiveHelperBox += boxOrigin * (responsiveBoxScale - 1.);
  #endif

  v_responsiveUV = uv;
  v_responsiveUV *= responsiveBoxScale;
  v_responsiveUV += boxOrigin * (responsiveBoxScale - 1.);
  v_responsiveUV += graphicOffset;
  v_responsiveUV /= u_scale;
  v_responsiveUV.x *= responsiveRatio;
  v_responsiveUV = graphicRotation * v_responsiveUV;
  v_responsiveUV.x /= responsiveRatio;

  // ===================================================

  float patternBoxRatio = givenBoxSize.x / givenBoxSize.y;
  vec2 patternBoxGivenSize = vec2(
  (u_worldWidth == 0.) ? u_resolution.x : givenBoxSize.x,
  (u_worldHeight == 0.) ? u_resolution.y : givenBoxSize.y
  );
  patternBoxRatio = patternBoxGivenSize.x / patternBoxGivenSize.y;

  vec3 boxSizeData = getBoxSize(patternBoxRatio, patternBoxGivenSize);
  v_patternBoxSize = boxSizeData.xy;
  float patternBoxNoFitBoxWidth = boxSizeData.z;
  vec2 patternBoxScale = u_resolution.xy / v_patternBoxSize;

  v_patternUV = uv;
  v_patternUV += graphicOffset / patternBoxScale;
  v_patternUV += boxOrigin;
  v_patternUV -= boxOrigin / patternBoxScale;
  v_patternUV *= u_resolution.xy;
  v_patternUV /= u_pixelRatio;
  if (u_fit > 0.) {
    v_patternUV *= (patternBoxNoFitBoxWidth / v_patternBoxSize.x);
  }
  v_patternUV /= u_scale;
  v_patternUV = graphicRotation * v_patternUV;
  v_patternUV += boxOrigin / patternBoxScale;
  v_patternUV -= boxOrigin;
  // x100 is a default multiplier between vertex and fragmant shaders
  // we use it to avoid UV presision issues
  v_patternUV *= .01;

  // ===================================================

  vec2 imageBoxSize;
  if (u_fit == 1.) { // contain
    imageBoxSize.x = min(u_resolution.x / u_imageAspectRatio, u_resolution.y) * u_imageAspectRatio;
  } else if (u_fit == 2.) { // cover
    imageBoxSize.x = max(u_resolution.x / u_imageAspectRatio, u_resolution.y) * u_imageAspectRatio;
  } else {
    imageBoxSize.x = min(10.0, 10.0 / u_imageAspectRatio * u_imageAspectRatio);
  }
  imageBoxSize.y = imageBoxSize.x / u_imageAspectRatio;
  vec2 imageBoxScale = u_resolution.xy / imageBoxSize;

  v_imageUV = uv;
  v_imageUV *= imageBoxScale;
  v_imageUV += boxOrigin * (imageBoxScale - 1.);
  v_imageUV += graphicOffset;
  v_imageUV /= u_scale;
  v_imageUV.x *= u_imageAspectRatio;
  v_imageUV = graphicRotation * v_imageUV;
  v_imageUV.x /= u_imageAspectRatio;

  v_imageUV += .5;
  v_imageUV.y = 1. - v_imageUV.y;
}`;var _c=8294400;class Wo{parentElement;canvasElement;gl;program=null;uniformLocations={};fragmentShader;rafId=null;lastRenderTime=0;currentFrame=0;speed=0;currentSpeed=0;providedUniforms;mipmaps=[];hasBeenDisposed=!1;resolutionChanged=!0;textures=new Map;minPixelRatio;maxPixelCount;isSafari=fa();uniformCache={};textureUnitMap=new Map;ownerDocument;constructor(e,t,o,i,a=0,r=0,n=2,u=_c,h=[]){if(e?.nodeType===1)this.parentElement=e;else throw Error("Paper Shaders: parent element must be an HTMLElement");if(this.ownerDocument=e.ownerDocument,!this.ownerDocument.querySelector("style[data-paper-shader]")){let T=this.ownerDocument.createElement("style");T.innerHTML=sa,T.setAttribute("data-paper-shader",""),this.ownerDocument.head.prepend(T)}let E=this.ownerDocument.createElement("canvas");this.canvasElement=E,this.parentElement.prepend(E),this.fragmentShader=t,this.providedUniforms=o,this.mipmaps=h,this.currentFrame=r,this.minPixelRatio=n,this.maxPixelCount=u;let p=E.getContext("webgl2",{antialias:!1,depth:!1,stencil:!1,...i});if(!p)throw Error("Paper Shaders: WebGL is not supported in this browser");this.gl=p,this.gl.pixelStorei(this.gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,!0),this.initProgram(),this.setupPositionAttribute(),this.setupUniforms(),this.setUniformValues(this.providedUniforms),this.setupResizeObserver(),visualViewport?.addEventListener("resize",this.handleVisualViewportChange),this.setupIntersectionObserver(),this.setSpeed(a),this.parentElement.setAttribute("data-paper-shader",""),this.parentElement.paperShaderMount=this,this.ownerDocument.addEventListener("visibilitychange",this.handleDocumentVisibilityChange)}initProgram=()=>{let e=la(this.gl,Lc,this.fragmentShader);if(!e)return;this.program=e,this.gl.useProgram(e)};setupPositionAttribute=()=>{let e=this.gl.getAttribLocation(this.program,"a_position"),t=this.gl.createBuffer();this.gl.bindBuffer(this.gl.ARRAY_BUFFER,t);let o=[-1,-1,1,-1,-1,1,-1,1,1,-1,1,1];this.gl.bufferData(this.gl.ARRAY_BUFFER,new Float32Array(o),this.gl.STATIC_DRAW),this.gl.enableVertexAttribArray(e),this.gl.vertexAttribPointer(e,2,this.gl.FLOAT,!1,0,0)};setupUniforms=()=>{let e={u_time:this.gl.getUniformLocation(this.program,"u_time"),u_pixelRatio:this.gl.getUniformLocation(this.program,"u_pixelRatio"),u_resolution:this.gl.getUniformLocation(this.program,"u_resolution")};Object.entries(this.providedUniforms).forEach(([t,o])=>{if(e[t]=this.gl.getUniformLocation(this.program,t),o instanceof HTMLImageElement){let i=`${t}AspectRatio`;e[i]=this.gl.getUniformLocation(this.program,i)}}),this.uniformLocations=e};renderScale=1;parentWidth=0;parentHeight=0;parentDevicePixelWidth=0;parentDevicePixelHeight=0;devicePixelsSupported=!1;intersectionObserver=null;isInViewport=!0;resizeObserver=null;setupResizeObserver=()=>{this.resizeObserver=new ResizeObserver(([e])=>{if(e?.borderBoxSize[0]){let t=e.devicePixelContentBoxSize?.[0];if(t!==void 0)this.devicePixelsSupported=!0,this.parentDevicePixelWidth=t.inlineSize,this.parentDevicePixelHeight=t.blockSize;this.parentWidth=e.borderBoxSize[0].inlineSize,this.parentHeight=e.borderBoxSize[0].blockSize}this.handleResize()}),this.resizeObserver.observe(this.canvasElement)};setupIntersectionObserver=()=>{let e=this.ownerDocument.defaultView;if(!e?.IntersectionObserver)return;this.intersectionObserver=new e.IntersectionObserver(([t])=>{this.isInViewport=t?.isIntersecting??!0,this.updateCurrentSpeed()}),this.intersectionObserver.observe(this.parentElement)};handleVisualViewportChange=()=>{this.resizeObserver?.disconnect(),this.setupResizeObserver()};handleResize=()=>{let e=0,t=0,o=Math.max(1,window.devicePixelRatio),i=visualViewport?.scale??1;if(this.devicePixelsSupported){let E=Math.max(1,this.minPixelRatio/o);e=this.parentDevicePixelWidth*E*i,t=this.parentDevicePixelHeight*E*i}else{let E=Math.max(o,this.minPixelRatio)*i;if(this.isSafari){let p=ha(this.ownerDocument);E*=Math.max(1,p)}e=Math.round(this.parentWidth)*E,t=Math.round(this.parentHeight)*E}let a=Math.sqrt(this.maxPixelCount)/Math.sqrt(e*t),r=Math.min(1,a),n=Math.round(e*r),u=Math.round(t*r),h=n/Math.round(this.parentWidth);if(this.canvasElement.width!==n||this.canvasElement.height!==u||this.renderScale!==h)this.renderScale=h,this.canvasElement.width=n,this.canvasElement.height=u,this.resolutionChanged=!0,this.gl.viewport(0,0,this.gl.canvas.width,this.gl.canvas.height),this.render(performance.now())};render=(e)=>{if(this.hasBeenDisposed)return;if(this.program===null){console.warn("Tried to render before program or gl was initialized");return}let t=e-this.lastRenderTime;if(this.lastRenderTime=e,this.currentSpeed!==0)this.currentFrame+=t*this.currentSpeed;if(this.gl.clear(this.gl.COLOR_BUFFER_BIT),this.gl.uniform1f(this.uniformLocations.u_time,this.currentFrame*0.001),this.resolutionChanged)this.gl.uniform2f(this.uniformLocations.u_resolution,this.gl.canvas.width,this.gl.canvas.height),this.gl.uniform1f(this.uniformLocations.u_pixelRatio,this.renderScale),this.resolutionChanged=!1;if(this.gl.drawArrays(this.gl.TRIANGLES,0,6),this.currentSpeed!==0)this.requestRender();else this.rafId=null};requestRender=()=>{if(this.rafId!==null)cancelAnimationFrame(this.rafId);this.rafId=requestAnimationFrame(this.render)};setTextureUniform=(e,t)=>{if(!t.complete||t.naturalWidth===0)throw Error(`Paper Shaders: image for uniform ${e} must be fully loaded`);let{texture:o,textureUnit:i}=this.createTexture(e);if(this.gl.texImage2D(this.gl.TEXTURE_2D,0,this.gl.RGBA,this.gl.RGBA,this.gl.UNSIGNED_BYTE,t),this.mipmaps.includes(e))this.gl.generateMipmap(this.gl.TEXTURE_2D),this.gl.texParameteri(this.gl.TEXTURE_2D,this.gl.TEXTURE_MIN_FILTER,this.gl.LINEAR_MIPMAP_LINEAR);let a=this.gl.getError();if(a!==this.gl.NO_ERROR||o===null){console.error("Paper Shaders: WebGL error when uploading texture:",a);return}this.textures.set(e,o);let r=this.uniformLocations[e];if(r){this.gl.uniform1i(r,i);let n=`${e}AspectRatio`,u=this.uniformLocations[n];if(u){let h=t.naturalWidth/t.naturalHeight;this.gl.uniform1f(u,h)}}};createTexture=(e)=>{let t=this.textures.get(e);if(t)this.gl.deleteTexture(t);if(!this.textureUnitMap.has(e))this.textureUnitMap.set(e,this.textureUnitMap.size);let o=this.textureUnitMap.get(e);this.gl.activeTexture(this.gl.TEXTURE0+o);let i=this.gl.createTexture();return this.gl.bindTexture(this.gl.TEXTURE_2D,i),this.gl.texParameteri(this.gl.TEXTURE_2D,this.gl.TEXTURE_WRAP_S,this.gl.CLAMP_TO_EDGE),this.gl.texParameteri(this.gl.TEXTURE_2D,this.gl.TEXTURE_WRAP_T,this.gl.CLAMP_TO_EDGE),this.gl.texParameteri(this.gl.TEXTURE_2D,this.gl.TEXTURE_MIN_FILTER,this.gl.LINEAR),this.gl.texParameteri(this.gl.TEXTURE_2D,this.gl.TEXTURE_MAG_FILTER,this.gl.LINEAR),{texture:i,textureUnit:o}};areUniformValuesEqual=(e,t)=>{if(e===t)return!0;if(Array.isArray(e)&&Array.isArray(t)&&e.length===t.length)return e.every((o,i)=>this.areUniformValuesEqual(o,t[i]));return!1};setUniformValues=(e)=>{Object.entries(e).forEach(([t,o])=>{let i=o;if(o instanceof HTMLImageElement)i=`${o.src.slice(0,200)}|${o.naturalWidth}x${o.naturalHeight}`;if(this.areUniformValuesEqual(this.uniformCache[t],i))return;this.uniformCache[t]=i;let a=this.uniformLocations[t];if(!a){console.warn(`Uniform location for ${t} not found`);return}if(o instanceof HTMLImageElement)this.setTextureUniform(t,o);else if(Array.isArray(o)){let r=null,n=null;if(o[0]!==void 0&&Array.isArray(o[0])){let u=o[0].length;if(o.every((h)=>h.length===u))r=o.flat(),n=u;else{console.warn(`All child arrays must be the same length for ${t}`);return}}else r=o,n=r.length;switch(n){case 2:this.gl.uniform2fv(a,r);break;case 3:this.gl.uniform3fv(a,r);break;case 4:this.gl.uniform4fv(a,r);break;case 9:this.gl.uniformMatrix3fv(a,!1,r);break;case 16:this.gl.uniformMatrix4fv(a,!1,r);break;default:console.warn(`Unsupported uniform array length: ${n}`)}}else if(typeof o==="number")this.gl.uniform1f(a,o);else if(typeof o==="boolean")this.gl.uniform1i(a,o?1:0);else console.warn(`Unsupported uniform type for ${t}: ${typeof o}`)})};getCurrentFrame=()=>{return this.currentFrame};setFrame=(e)=>{this.currentFrame=e,this.lastRenderTime=performance.now(),this.renderUnlessAnimating()};setSpeed=(e=1)=>{this.speed=e,this.updateCurrentSpeed()};updateCurrentSpeed=()=>{this.setCurrentSpeed(this.ownerDocument.hidden||!this.isInViewport?0:this.speed)};setCurrentSpeed=(e)=>{if(this.currentSpeed=e,this.rafId===null&&e!==0)this.lastRenderTime=performance.now(),this.rafId=requestAnimationFrame(this.render);if(this.rafId!==null&&e===0)cancelAnimationFrame(this.rafId),this.rafId=null};setMaxPixelCount=(e=_c)=>{this.maxPixelCount=e,this.handleResize()};setMinPixelRatio=(e=2)=>{this.minPixelRatio=e,this.handleResize()};setUniforms=(e)=>{this.setUniformValues(e),this.providedUniforms={...this.providedUniforms,...e},this.renderUnlessAnimating()};renderUnlessAnimating=()=>{if(this.rafId===null)this.render(performance.now())};handleDocumentVisibilityChange=()=>{this.updateCurrentSpeed()};dispose=()=>{if(this.hasBeenDisposed=!0,this.rafId!==null)cancelAnimationFrame(this.rafId),this.rafId=null;if(this.gl&&this.program)this.textures.forEach((e)=>{this.gl.deleteTexture(e)}),this.textures.clear(),this.gl.deleteProgram(this.program),this.program=null,this.gl.bindBuffer(this.gl.ARRAY_BUFFER,null),this.gl.bindBuffer(this.gl.ELEMENT_ARRAY_BUFFER,null),this.gl.bindRenderbuffer(this.gl.RENDERBUFFER,null),this.gl.bindFramebuffer(this.gl.FRAMEBUFFER,null),this.gl.getError();if(this.gl.getExtension("WEBGL_lose_context")?.loseContext(),this.resizeObserver)this.resizeObserver.disconnect(),this.resizeObserver=null;if(this.intersectionObserver)this.intersectionObserver.disconnect(),this.intersectionObserver=null;visualViewport?.removeEventListener("resize",this.handleVisualViewportChange),this.ownerDocument.removeEventListener("visibilitychange",this.handleDocumentVisibilityChange),this.uniformLocations={},this.canvasElement.remove(),delete this.parentElement.paperShaderMount}}function Sc(e,t,o){let i=e.createShader(t);if(!i)return null;if(e.shaderSource(i,o),e.compileShader(i),!e.getShaderParameter(i,e.COMPILE_STATUS))return console.error("An error occurred compiling the shaders: "+e.getShaderInfoLog(i)),e.deleteShader(i),null;return i}function la(e,t,o){let i=e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.MEDIUM_FLOAT),a=i?i.precision:null;if(a&&a<23)t=t.replace(/precision\s+(lowp|mediump)\s+float;/g,"precision highp float;"),o=o.replace(/precision\s+(lowp|mediump)\s+float/g,"precision highp float").replace(/\b(uniform|varying|attribute)\s+(lowp|mediump)\s+(\w+)/g,"$1 highp $3");let r=Sc(e,e.VERTEX_SHADER,t),n=Sc(e,e.FRAGMENT_SHADER,o);if(!r||!n)return null;let u=e.createProgram();if(!u)return null;if(e.attachShader(u,r),e.attachShader(u,n),e.linkProgram(u),!e.getProgramParameter(u,e.LINK_STATUS))return console.error("Unable to initialize the shader program: "+e.getProgramInfoLog(u)),e.deleteProgram(u),e.deleteShader(r),e.deleteShader(n),null;return e.detachShader(u,r),e.detachShader(u,n),e.deleteShader(r),e.deleteShader(n),u}var sa=`@layer paper-shaders {
  :where([data-paper-shader]) {
    isolation: isolate;
    position: relative;

    & > canvas {
      contain: strict;
      display: block;
      position: absolute;
      inset: 0;
      z-index: -1;
      width: 100%;
      height: 100%;
      border-radius: inherit;
      corner-shape: inherit;
    }
  }
}`;function fa(){let e=navigator.userAgent.toLowerCase();return e.includes("safari")&&!e.includes("chrome")&&!e.includes("android")}function ha(e){let t=visualViewport?.scale??1,o=visualViewport?.width??window.innerWidth,i=window.innerWidth-e.documentElement.clientWidth,a=t*o+i,r=outerWidth/a,n=Math.round(100*r);if(n%5===0)return n/100;if(n===33)return 0.3333333333333333;if(n===67)return 0.6666666666666666;if(n===133)return 1.3333333333333333;return r}var dt={fit:"contain",scale:1,rotation:0,offsetX:0,offsetY:0,originX:0.5,originY:0.5,worldWidth:0,worldHeight:0};var Jt={none:0,contain:1,cover:2};var co=`
#define TWO_PI 6.28318530718
#define PI 3.14159265358979323846
`;var Dc=`
  float randomR(vec2 p) {
    vec2 uv = floor(p) / 100. + .5;
    return texture(u_noiseTexture, fract(uv)).r;
  }
`,Ic=`
  vec2 randomGB(vec2 p) {
    vec2 uv = floor(p) / 100. + .5;
    return texture(u_noiseTexture, fract(uv)).gb;
  }
`,ro=`
  color += 1. / 256. * (fract(sin(dot(.014 * gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453123) - .5);
`;var $o={maxColorCount:10,maxNoiseIterations:8},yi=`#version 300 es
precision mediump float;

uniform float u_time;

uniform sampler2D u_noiseTexture;

uniform vec4 u_colorBack;
uniform vec4 u_colors[${$o.maxColorCount}];
uniform float u_colorsCount;

uniform float u_thickness;
uniform float u_radius;
uniform float u_innerShape;
uniform float u_noiseScale;
uniform float u_noiseIterations;

in vec2 v_objectUV;

out vec4 fragColor;

${co}
${Dc}
float valueNoise(vec2 st) {
  vec2 i = floor(st);
  vec2 f = fract(st);
  float a = randomR(i);
  float b = randomR(i + vec2(1.0, 0.0));
  float c = randomR(i + vec2(0.0, 1.0));
  float d = randomR(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  float x1 = mix(a, b, u.x);
  float x2 = mix(c, d, u.x);
  return mix(x1, x2, u.y);
}
vec2 fbm(vec2 n0, vec2 n1) {
  vec2 total = vec2(0.0);
  float amplitude = .4;
  for (int i = 0; i < ${$o.maxNoiseIterations}; i++) {
    if (i >= int(u_noiseIterations)) break;
    total.x += valueNoise(n0) * amplitude;
    total.y += valueNoise(n1) * amplitude;
    n0 *= 1.99;
    n1 *= 1.99;
    amplitude *= 0.65;
  }
  return total;
}

float getNoise(vec2 uv, vec2 pUv, float t) {
  vec2 pUvLeft = pUv + .03 * t;
  float period = max(abs(u_noiseScale * TWO_PI), 1e-6);
  vec2 pUvRight = vec2(fract(pUv.x / period) * period, pUv.y) + .03 * t;
  vec2 noise = fbm(pUvLeft, pUvRight);
  return mix(noise.y, noise.x, smoothstep(-.25, .25, uv.x));
}

float getRingShape(vec2 uv) {
  float radius = u_radius;
  float thickness = u_thickness;

  float distance = length(uv);
  float ringValue = 1. - smoothstep(radius, radius + thickness, distance);
  ringValue *= smoothstep(radius - pow(u_innerShape, 3.) * thickness, radius, distance);

  return ringValue;
}

void main() {
  vec2 shape_uv = v_objectUV;

  float t = u_time;

  float cycleDuration = 3.;
  float period2 = 2.0 * cycleDuration;
  float localTime1 = fract((0.1 * t + cycleDuration) / period2) * period2;
  float localTime2 = fract((0.1 * t) / period2) * period2;
  float timeBlend = .5 + .5 * sin(.1 * t * PI / cycleDuration - .5 * PI);

  float atg = atan(shape_uv.y, shape_uv.x) + .001;
  float l = length(shape_uv);
  float radialOffset = .5 * l - inversesqrt(max(1e-4, l));
  vec2 polar_uv1 = vec2(atg, localTime1 - radialOffset) * u_noiseScale;
  vec2 polar_uv2 = vec2(atg, localTime2 - radialOffset) * u_noiseScale;
  
  float noise1 = getNoise(shape_uv, polar_uv1, t);
  float noise2 = getNoise(shape_uv, polar_uv2, t);

  float noise = mix(noise1, noise2, timeBlend);

  shape_uv *= (.8 + 1.2 * noise);

  float ringShape = getRingShape(shape_uv);

  float mixer = ringShape * ringShape * (u_colorsCount - 1.);
  int idxLast = int(u_colorsCount) - 1;
  vec4 gradient = u_colors[idxLast];
  gradient.rgb *= gradient.a;
  for (int i = ${$o.maxColorCount} - 2; i >= 0; i--) {
    float localT = clamp(mixer - float(idxLast - i - 1), 0., 1.);
    vec4 c = u_colors[i];
    c.rgb *= c.a;
    gradient = mix(gradient, c, localT);
  }

  vec3 color = gradient.rgb * ringShape;
  float opacity = gradient.a * ringShape;

  vec3 bgColor = u_colorBack.rgb * u_colorBack.a;
  color = color + bgColor * (1. - opacity);
  opacity = opacity + u_colorBack.a * (1. - opacity);

  ${ro}

  fragColor = vec4(color, opacity);
}
`;var Yo={maxColorCount:5,maxSpots:4},Ti=`#version 300 es
precision lowp float;

uniform float u_time;

uniform vec4 u_colorBack;
uniform vec4 u_colors[${Yo.maxColorCount}];
uniform float u_colorsCount;
uniform float u_roundness;
uniform float u_thickness;
uniform float u_marginLeft;
uniform float u_marginRight;
uniform float u_marginTop;
uniform float u_marginBottom;
uniform float u_aspectRatio;
uniform float u_softness;
uniform float u_intensity;
uniform float u_bloom;
uniform float u_spotSize;
uniform float u_spots;
uniform float u_pulse;
uniform float u_smoke;
uniform float u_smokeSize;

uniform sampler2D u_noiseTexture;

in vec2 v_responsiveUV;
in vec2 v_responsiveBoxGivenSize;
in vec2 v_patternUV;

out vec4 fragColor;

${co}

float beat(float time) {
  float first = pow(abs(sin(time * TWO_PI)), 10.);
  float second = pow(abs(sin((time - .15) * TWO_PI)), 10.);

  return clamp(first + 0.6 * second, 0.0, 1.0);
}

float sst(float edge0, float edge1, float x) {
  return smoothstep(edge0, edge1, x);
}

float roundedBox(vec2 uv, vec2 halfSize, float distance, float cornerDistance, float thickness, float softness) {
  float borderDistance = abs(distance);
  float aa = 2. * fwidth(distance);
  float border = 1. - sst(min(mix(thickness, -thickness, softness), thickness + aa), max(mix(thickness, -thickness, softness), thickness + aa), borderDistance);
  float cornerFadeCircles = 0.;
  cornerFadeCircles = mix(1., cornerFadeCircles, sst(0., 1., length((uv + halfSize) / thickness)));
  cornerFadeCircles = mix(1., cornerFadeCircles, sst(0., 1., length((uv - vec2(-halfSize.x, halfSize.y)) / thickness)));
  cornerFadeCircles = mix(1., cornerFadeCircles, sst(0., 1., length((uv - vec2(halfSize.x, -halfSize.y)) / thickness)));
  cornerFadeCircles = mix(1., cornerFadeCircles, sst(0., 1., length((uv - halfSize) / thickness)));
  aa = fwidth(cornerDistance);
  float cornerFade = sst(0., mix(aa, thickness, softness), cornerDistance);
  cornerFade *= cornerFadeCircles;
  border += cornerFade;
  return border;
}

${Ic}

float randomG(vec2 p) {
  vec2 uv = floor(p) / 100. + .5;
  return texture(u_noiseTexture, fract(uv)).g;
}
float valueNoise(vec2 st) {
  vec2 i = floor(st);
  vec2 f = fract(st);
  float a = randomG(i);
  float b = randomG(i + vec2(1.0, 0.0));
  float c = randomG(i + vec2(0.0, 1.0));
  float d = randomG(i + vec2(1.0, 1.0));
  vec2 u = f * f * (3.0 - 2.0 * f);
  float x1 = mix(a, b, u.x);
  float x2 = mix(c, d, u.x);
  return mix(x1, x2, u.y);
}

void main() {
  const float firstFrameOffset = 109.;
  float t = 1.2 * (u_time + firstFrameOffset);

  vec2 borderUV = v_responsiveUV;
  float pulse = u_pulse * beat(.18 * u_time);

  float canvasRatio = v_responsiveBoxGivenSize.x / v_responsiveBoxGivenSize.y;
  vec2 halfSize = vec2(.5);
  borderUV.x *= max(canvasRatio, 1.);
  borderUV.y /= min(canvasRatio, 1.);
  halfSize.x *= max(canvasRatio, 1.);
  halfSize.y /= min(canvasRatio, 1.);

  float mL = u_marginLeft;
  float mR = u_marginRight;
  float mT = u_marginTop;
  float mB = u_marginBottom;
  float mX = mL + mR;
  float mY = mT + mB;

  if (u_aspectRatio > 0.) {
    float shapeRatio = canvasRatio * (1. - mX) / max(1. - mY, 1e-6);
    float freeX = shapeRatio > 1. ? (1. - mX) * (1. - 1. / max(abs(shapeRatio), 1e-6)) : 0.;
    float freeY = shapeRatio < 1. ? (1. - mY) * (1. - shapeRatio) : 0.;
    mL += freeX * 0.5;
    mR += freeX * 0.5;
    mT += freeY * 0.5;
    mB += freeY * 0.5;
    mX = mL + mR;
    mY = mT + mB;
  }

  float thickness = .5 * u_thickness * min(halfSize.x, halfSize.y);

  halfSize.x *= (1. - mX);
  halfSize.y *= (1. - mY);

  vec2 centerShift = vec2(
  (mL - mR) * max(canvasRatio, 1.) * 0.5,
  (mB - mT) / min(canvasRatio, 1.) * 0.5
  );

  borderUV -= centerShift;
  halfSize -= mix(thickness, 0., u_softness);

  float radius = mix(0., min(halfSize.x, halfSize.y), u_roundness);
  vec2 d = abs(borderUV) - halfSize + radius;
  float outsideDistance = length(max(d, .0001)) - radius;
  float insideDistance = min(max(d.x, d.y), .0001);
  float cornerDistance = abs(min(max(d.x, d.y) - .45 * radius, .0));
  float distance = outsideDistance + insideDistance;

  float borderThickness = mix(thickness, 3. * thickness, u_softness);
  float border = roundedBox(borderUV, halfSize, distance, cornerDistance, borderThickness, u_softness);
  border = pow(border, 1. + u_softness);

  vec2 smokeUV = .3 * u_smokeSize * v_patternUV;
  float smoke = clamp(3. * valueNoise(2.7 * smokeUV + .5 * t), 0., 1.);
  smoke -= valueNoise(3.4 * smokeUV - .5 * t);
  float smokeThickness = thickness + .2;
  smokeThickness = min(.4, max(smokeThickness, .1));
  smoke *= roundedBox(borderUV, halfSize, distance, cornerDistance, smokeThickness, 1.);
  smoke = 30. * smoke * smoke;
  smoke *= mix(0., .5, pow(u_smoke, 2.));
  smoke *= mix(1., pulse, u_pulse);
  smoke = clamp(smoke, 0., 1.);
  border += smoke;

  border = clamp(border, 0., 1.);

  vec3 blendColor = vec3(0.);
  float blendAlpha = 0.;
  vec3 addColor = vec3(0.);
  float addAlpha = 0.;

  float bloom = 4. * u_bloom;
  float intensity = 1. + (1. + 4. * u_softness) * u_intensity;

  float angle = atan(borderUV.y, borderUV.x) / TWO_PI;

  float spotShrink = clamp(1. + u_spotSize, 0., 1.);
  float spotGrow = max(u_spotSize, 0.);
  spotGrow = .6 * spotGrow * spotGrow;

  for (int colorIdx = 0; colorIdx < ${Yo.maxColorCount}; colorIdx++) {
    if (colorIdx >= int(u_colorsCount)) break;
    float colorIdxF = float(colorIdx);

    vec3 c = u_colors[colorIdx].rgb * u_colors[colorIdx].a;
    float a = u_colors[colorIdx].a;

    for (int spotIdx = 0; spotIdx < ${Yo.maxSpots}; spotIdx++) {
      if (spotIdx >= int(u_spots)) break;
      float spotIdxF = float(spotIdx);

      vec2 randVal = randomGB(vec2(spotIdxF * 10. + 2., 40. + colorIdxF));

      float time = (.1 + .15 * abs(sin(spotIdxF * (2. + colorIdxF)) * cos(spotIdxF * (2. + 2.5 * colorIdxF)))) * t + randVal.x * 3.;
      time *= mix(1., -1., step(.5, randVal.y));

      float mask = .5 + .5 * mix(
      sin(t + spotIdxF * (5. - 1.5 * colorIdxF)),
      cos(t + spotIdxF * (3. + 1.3 * colorIdxF)),
      step(mod(colorIdxF, 2.), .5)
      );

      float p = clamp(2. * u_pulse - randVal.x, 0., 1.);
      mask = mix(mask, pulse, p);

      float atg1 = fract(angle + time);
      float spotSize = (.05 + .05 * randVal.x) * spotShrink + spotGrow;
      spotSize = max(mix(spotSize, .1, p), 1e-3);
      float sector = sst(.5 - spotSize, .5, atg1) * (1. - sst(.5, .5 + spotSize, atg1));
      sector *= spotShrink;

      sector *= mask;
      sector *= border;
      sector *= intensity;
      sector = clamp(sector, 0., 1.);

      vec3 srcColor = c * sector;
      float srcAlpha = a * sector;

      blendColor += ((1. - blendAlpha) * srcColor);
      blendAlpha = blendAlpha + (1. - blendAlpha) * srcAlpha;
      addColor += srcColor;
      addAlpha += srcAlpha;
    }
  }

  vec3 accumColor = mix(blendColor, addColor, bloom);
  float accumAlpha = mix(blendAlpha, addAlpha, bloom);
  accumAlpha = clamp(accumAlpha, 0., 1.);

  vec3 bgColor = u_colorBack.rgb * u_colorBack.a;
  vec3 color = accumColor + (1. - accumAlpha) * bgColor;
  float opacity = accumAlpha + (1. - accumAlpha) * u_colorBack.a;

  ${ro}

  fragColor = vec4(color, opacity);
}`,bi={auto:0,square:1};var Zo={maxColorCount:7},wi=`#version 300 es
precision lowp float;

uniform float u_time;
uniform mediump float u_scale;

uniform vec4 u_colors[${Zo.maxColorCount}];
uniform float u_colorsCount;
uniform vec4 u_colorBack;
uniform float u_density;
uniform float u_angle1;
uniform float u_angle2;
uniform float u_length;
uniform bool u_edges;
uniform float u_blur;
uniform float u_fadeIn;
uniform float u_fadeOut;
uniform float u_gradient;

in vec2 v_objectUV;

out vec4 fragColor;

${co}

const float zLimit = .5;

vec3 getPanel(float angle, vec2 uv, vec2 uvPx, float invLength, float aa) {
  float sinA = sin(angle);
  float cosA = cos(angle);

  float denom = sinA - uv.y * cosA;
  if (abs(denom) < 1e-4) return vec3(0.);

  float z = uv.y / denom;

  if (z <= 0. || z > zLimit) return vec3(0.);

  float zRatio = z / zLimit;
  float panelMap = 1. - zRatio;
  float x = uv.x * (cosA * z + 1.) * invLength;

  float zOffset = zRatio - .5;
  float left = -.5 + zOffset * u_angle1;
  float right = .5 - zOffset * u_angle2;
  float invDenom = 1. / denom;
  float dzRatio = sinA * invDenom * invDenom / zLimit;
  float dxdx = (cosA * z + 1.) * invLength;
  float dxdy = uv.x * cosA * dzRatio * zLimit * invLength;
  float aaLeft = max(aa, dot(abs(vec2(dxdx, dxdy - u_angle1 * dzRatio)), uvPx));
  float aaRight = max(aa, dot(abs(vec2(dxdx, dxdy + u_angle2 * dzRatio)), uvPx));
  float blur = 2. * panelMap * u_blur;
  float blurLeft = aaLeft + blur;
  float blurRight = aaRight + blur;

  float leftEdge1 = left - blurLeft;
  float leftEdge2 = left + .25 * blurLeft;
  float rightEdge1 = right - .25 * blurRight;
  float rightEdge2 = right + blurRight;

  float panel = smoothstep(leftEdge1, leftEdge2, x) * (1.0 - smoothstep(rightEdge1, rightEdge2, x));
  float mapPx = abs(dzRatio) * uvPx.y;
  panel *= mix(0., panel, smoothstep(0., max(.01 / u_scale, mapPx), panelMap));

  float midScreen = abs(sinA);
  if (u_edges == true) {
    panelMap = mix(.99, panelMap, panel * clamp(panelMap / max(.15 * (1. - pow(midScreen, .1)), 1e-4), 0.0, 1.0));
  } else if (midScreen < .07) {
    panel *= midScreen / .07;
  }

  return vec3(panel, panelMap, mapPx);
}

vec4 blendColor(vec4 colorA, float panelMask, float panelMap, float mapPx) {
  float fade = 1. - smoothstep(min(.97 - .97 * u_fadeIn, 1. - mapPx), 1., panelMap);

  fade *= smoothstep(-.2 * (1. - u_fadeOut), u_fadeOut, panelMap);

  vec3 blendedRGB = mix(vec3(0.), colorA.rgb, fade);
  float blendedAlpha = mix(0., colorA.a, fade);

  return vec4(blendedRGB, blendedAlpha) * panelMask;
}

void main() {
  vec2 uv = v_objectUV;
  uv *= 1.25;

  float t = .02 * u_time;
  t = fract(t);
  bool reverseTime = (t < 0.5);

  vec3 color = vec3(0.);
  float opacity = 0.;

  float aa = .005 / u_scale;
  vec2 uvPx = fwidth(uv);
  int colorsCount = int(u_colorsCount);

  vec4 premultipliedColors[${Zo.maxColorCount}];
  for (int i = 0; i < ${Zo.maxColorCount}; i++) {
    if (i >= colorsCount) break;
    vec4 c = u_colors[i];
    c.rgb *= c.a;
    premultipliedColors[i] = c;
  }

  float invLength = 1.5 / max(u_length, .001);

  float totalColorWeight = 0.;
  int panelsNumber = 12;

  float densityNormalizer = 1.;
  if (colorsCount == 4) {
    panelsNumber = 16;
    densityNormalizer = 1.34;
  } else if (colorsCount == 5) {
    panelsNumber = 20;
    densityNormalizer = 1.67;
  } else if (colorsCount == 7) {
    panelsNumber = 14;
    densityNormalizer = 1.17;
  }

  float fPanelsNumber = float(panelsNumber);

  float totalPanelsShape = 0.;
  float panelGrad = 1. - clamp(u_gradient, 0., 1.);

  for (int set = 0; set < 2; set++) {
    bool isForward = (set == 0 && !reverseTime) || (set == 1 && reverseTime);
    if (!isForward) continue;

    for (int i = 0; i <= 20; i++) {
      if (i >= panelsNumber) break;

      int idx = panelsNumber - 1 - i;

      float offset = float(idx) / fPanelsNumber;
      if (set == 1) {
        offset += .5;
      }

      float densityFract = densityNormalizer * fract(t + offset);
      float angleNorm = densityFract / u_density;
      if (densityFract >= .5 || angleNorm >= .3) continue;

      float smoothDensity = clamp((.5 - densityFract) / .1, 0., 1.) * clamp(densityFract / .01, 0., 1.);
      float smoothAngle = clamp((.3 - angleNorm) / .05, 0., 1.);
      if (smoothDensity * smoothAngle < .001) continue;

      vec3 panel = getPanel(angleNorm * TWO_PI + PI, uv, uvPx, invLength, aa);
      if (panel[0] <= .001) continue;
      float panelMask = panel[0] * smoothDensity * smoothAngle;
      float panelMap = panel[1];

      int colorIdx = idx % colorsCount;
      int nextColorIdx = (idx + 1) % colorsCount;

      vec4 colorA = premultipliedColors[colorIdx];
      vec4 colorB = premultipliedColors[nextColorIdx];

      colorA = mix(colorA, colorB, max(0., smoothstep(.0, .45, panelMap) - panelGrad));
      vec4 blended = blendColor(colorA, panelMask, panelMap, panel[2]);
      color = blended.rgb + color * (1. - blended.a);
      opacity = blended.a + opacity * (1. - blended.a);
    }


    for (int i = 0; i <= 20; i++) {
      if (i >= panelsNumber) break;

      int idx = panelsNumber - 1 - i;

      float offset = float(idx) / fPanelsNumber;
      if (set == 0) {
        offset += .5;
      }

      float densityFract = densityNormalizer * fract(-t + offset);
      float angleNorm = -densityFract / u_density;
      if (densityFract >= .5 || angleNorm < -.3) continue;

      float smoothDensity = clamp((.5 - densityFract) / .1, 0., 1.) * clamp(densityFract / .01, 0., 1.);
      float smoothAngle = clamp((angleNorm + .3) / .05, 0., 1.);
      if (smoothDensity * smoothAngle < .001) continue;

      vec3 panel = getPanel(angleNorm * TWO_PI + PI, uv, uvPx, invLength, aa);
      float panelMask = panel[0] * smoothDensity * smoothAngle;
      if (panelMask <= .001) continue;
      float panelMap = panel[1];

      int colorIdx = (colorsCount - (idx % colorsCount)) % colorsCount;
      if (colorIdx < 0) colorIdx += colorsCount;
      int nextColorIdx = (colorIdx + 1) % colorsCount;

      vec4 colorA = premultipliedColors[colorIdx];
      vec4 colorB = premultipliedColors[nextColorIdx];

      colorA = mix(colorA, colorB, max(0., smoothstep(.0, .45, panelMap) - panelGrad));
      vec4 blended = blendColor(colorA, panelMask, panelMap, panel[2]);
      color = blended.rgb + color * (1. - blended.a);
      opacity = blended.a + opacity * (1. - blended.a);
    }
  }

  vec3 bgColor = u_colorBack.rgb * u_colorBack.a;
  color = color + bgColor * (1.0 - opacity);
  opacity = opacity + u_colorBack.a * (1.0 - opacity);

  ${ro}

  fragColor = vec4(color, opacity);
}
`;function Ot(e){if(Array.isArray(e)){if(e.length===4)return e;if(e.length===3)return[...e,1];return ao}if(typeof e!=="string")return ao;let t,o,i,a=1;if(e.startsWith("#"))[t,o,i,a]=ma(e);else if(e.startsWith("rgb")){let r=va(e);if(r===null)return ao;[t,o,i,a]=r}else if(e.startsWith("hsl")){let r=da(e);if(r===null)return ao;[t,o,i,a]=pa(r)}else return console.error("Unsupported color format",e),ao;return[Po(t,0,1),Po(o,0,1),Po(i,0,1),Po(a,0,1)]}function ma(e){if(e=e.replace(/^#/,""),e.length===3||e.length===4)e=e.split("").map((r)=>r+r).join("");if(e.length===6)e=e+"ff";if(!/^[0-9a-f]{8}$/i.test(e))return console.warn("Invalid hex color"),ao;let t=parseInt(e.slice(0,2),16)/255,o=parseInt(e.slice(2,4),16)/255,i=parseInt(e.slice(4,6),16)/255,a=parseInt(e.slice(6,8),16)/255;return[t,o,i,a]}function va(e){let t=e.match(/^rgba?\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+))?\s*\)$/i);if(!t)return null;return[parseInt(t[1]??"0")/255,parseInt(t[2]??"0")/255,parseInt(t[3]??"0")/255,t[4]===void 0?1:parseFloat(t[4])]}function da(e){let t=e.match(/^hsla?\s*\(\s*(\d+)\s*,\s*(\d+)%\s*,\s*(\d+)%\s*(?:,\s*([0-9.]+))?\s*\)$/i);if(!t)return null;return[parseInt(t[1]??"0"),parseInt(t[2]??"0"),parseInt(t[3]??"0"),t[4]===void 0?1:parseFloat(t[4])]}function pa(e){let[t,o,i,a]=e,r=t/360,n=o/100,u=i/100,h,E,p;if(o===0)h=E=p=u;else{let T=(R,K,L)=>{if(L<0)L+=1;if(L>1)L-=1;if(L<0.16666666666666666)return R+(K-R)*6*L;if(L<0.5)return K;if(L<0.6666666666666666)return R+(K-R)*(0.6666666666666666-L)*6;return R},w=u<0.5?u*(1+n):u+n-u*n,v=2*u-w;h=T(v,w,r+0.3333333333333333),E=T(v,w,r),p=T(v,w,r-0.3333333333333333)}return[h,E,p,a]}var Po=(e,t,o)=>Math.min(Math.max(e,t),o),ao=[0.5,0.5,0.5,1];function go(){if(typeof window>"u")return;let e=new Image;return e.src=xa,e}var xa="data:image/png;base64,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";var Fi="data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==";function Oc(e){let t=ve(void 0),o=li((i)=>{let a=e.map((r)=>{if(r==null)return;if(typeof r==="function"){let n=r,u=n(i);return typeof u==="function"?u:()=>{n(null)}}return r.current=i,()=>{r.current=null}});return()=>{a.forEach((r)=>r?.())}},e);return yo(()=>{if(e.every((i)=>i==null))return null;return(i)=>{if(t.current)t.current(),t.current=void 0;if(i!=null)t.current=o(i)}},e)}function Ri(e){if(e.naturalWidth<1024&&e.naturalHeight<1024){if(e.naturalWidth<1||e.naturalHeight<1)return;let t=e.naturalWidth/e.naturalHeight;e.width=Math.round(t>1?1024*t:1024),e.height=Math.round(t>1?1024:1024/t)}}async function Uc(e){let t={},o=[],i=(r)=>{try{if(r.startsWith("/"))return!0;return new URL(r),!0}catch{return!1}},a=(r)=>{try{if(r.startsWith("/"))return!1;return new URL(r,window.location.origin).origin!==window.location.origin}catch{return!1}};return Object.entries(e).forEach(([r,n])=>{if(typeof n==="string"){let u=n||Fi;if(!i(u)){console.warn(`Uniform "${r}" has invalid URL "${u}". Skipping image loading.`);return}let h=new Promise((E,p)=>{let T=new Image;if(a(u))T.crossOrigin="anonymous";T.onload=()=>{Ri(T),t[r]=T,E()},T.onerror=()=>{console.error(`Could not set uniforms. Failed to load image at ${u}`),p()},T.src=u});o.push(h)}else if(n instanceof HTMLImageElement){let u=n.decode().then(()=>{Ri(n),t[r]=n});o.push(u)}else t[r]=n}),await Promise.all(o),t}var jt=Qi(function({fragmentShader:t,uniforms:o,webGlContextAttributes:i,speed:a=0,frame:r=0,width:n,height:u,minPixelRatio:h,maxPixelCount:E,mipmaps:p,style:T,...w},v){let[R,K]=$t(!1),L=ve(null),X=ve(null),G=ve(i);ze(()=>{return(async()=>{let ke=await Uc(o);if(L.current&&!X.current)X.current=new Wo(L.current,t,ke,G.current,a,r,h,E,p),K(!0)})(),()=>{X.current?.dispose(),X.current=null}},[t]),ze(()=>{let W=!1;return(async()=>{let at=await Uc(o);if(!W)X.current?.setUniforms(at)})(),()=>{W=!0}},[o,R]),ze(()=>{X.current?.setSpeed(a)},[a,R]),ze(()=>{X.current?.setMaxPixelCount(E)},[E,R]),ze(()=>{X.current?.setMinPixelRatio(h)},[h,R]),ze(()=>{X.current?.setFrame(r)},[r,R]);let j=Oc([L,v]);return Ve("div",{ref:j,style:n!==void 0||u!==void 0?{width:typeof n==="string"&&isNaN(+n)===!1?+n:n,height:typeof u==="string"&&isNaN(+u)===!1?+u:u,...T}:T,...w})});jt.displayName="ShaderMount";function no(e,t){if(Object.keys(e).length!==Object.keys(t).length)return!1;for(let o in e){if(o==="colors"){let i=Array.isArray(e.colors),a=Array.isArray(t.colors);if(!i||!a){if(Object.is(e.colors,t.colors)===!1)return!1;continue}if(e.colors?.length!==t.colors?.length)return!1;if(!e.colors?.every((r,n)=>r===t.colors?.[n]))return!1;continue}if(Object.is(e[o],t[o])===!1)return!1}return!0}var Je={name:"Default",params:{...dt,speed:0.5,frame:0,colorBack:"#000000",colors:["#ffffff"],noiseScale:3,noiseIterations:8,radius:0.25,thickness:0.65,innerShape:0.7,scale:0.8}},Fu={name:"Solar",params:{...dt,speed:1,frame:0,colorBack:"#000000",colors:["#ffffff","#ffca0a","#fc6203","#fc620366"],noiseScale:2,noiseIterations:3,radius:0.4,thickness:0.8,innerShape:2,scale:2,offsetY:1}},Ru={name:"Line",params:{...dt,frame:0,colorBack:"#000000",colors:["#4540a4","#1fe8ff"],noiseScale:1.1,noiseIterations:2,radius:0.38,thickness:0.01,innerShape:0.88,speed:4}},Au={name:"Cloud",params:{...dt,frame:0,colorBack:"#81ADEC",colors:["#ffffff"],noiseScale:3,noiseIterations:8,radius:0.5,thickness:0.65,innerShape:0.85,speed:0.5,scale:2.5}};var Bc=to(function({speed:t=Je.params.speed,frame:o=Je.params.frame,colorBack:i=Je.params.colorBack,colors:a=Je.params.colors,noiseScale:r=Je.params.noiseScale,thickness:n=Je.params.thickness,radius:u=Je.params.radius,innerShape:h=Je.params.innerShape,noiseIterations:E=Je.params.noiseIterations,fit:p=Je.params.fit,scale:T=Je.params.scale,rotation:w=Je.params.rotation,originX:v=Je.params.originX,originY:R=Je.params.originY,offsetX:K=Je.params.offsetX,offsetY:L=Je.params.offsetY,worldWidth:X=Je.params.worldWidth,worldHeight:G=Je.params.worldHeight,...j}){let W={u_colorBack:Ot(i),u_colors:a.map(Ot),u_colorsCount:a.length,u_noiseScale:r,u_thickness:n,u_radius:u,u_innerShape:h,u_noiseIterations:E,u_noiseTexture:go(),u_fit:Jt[p],u_scale:T,u_rotation:w,u_offsetX:K,u_offsetY:L,u_originX:v,u_originY:R,u_worldWidth:X,u_worldHeight:G};return Ve(jt,{...j,speed:t,frame:o,fragmentShader:yi,uniforms:W})},no);var Ue={name:"Default",params:{...dt,speed:0.5,frame:0,colors:["#ff9d00","#fd4f30","#809bff","#6d2eff","#333aff","#f15cff","#ffd557"],colorBack:"#000000",angle1:0,angle2:0,length:1.1,edges:!1,blur:0,fadeIn:1,fadeOut:0.3,gradient:0,density:3,scale:0.8}},Du={name:"Glass",params:{...dt,rotation:112,speed:1,frame:0,colors:["#00cfff","#ff2d55","#34c759","#af52de"],colorBack:"#ffffff00",angle1:0.3,angle2:0.3,length:1,edges:!0,blur:0.25,fadeIn:0.85,fadeOut:0.3,gradient:0,density:1.6}},Iu={name:"Gradient",params:{...dt,speed:0.5,frame:0,colors:["#f2ff00","#00000000","#00000000","#5a0283","#005eff"],colorBack:"#8ffff2",angle1:0.4,angle2:0.4,length:3,edges:!1,blur:0.5,fadeIn:1,fadeOut:0.39,gradient:0.78,density:1.65,scale:1.72,rotation:270,offsetX:0.18}},Ou={name:"Opening",params:{...dt,speed:2,frame:0,colors:["#00ffff"],colorBack:"#570044",angle1:-1,angle2:-1,length:0.52,edges:!1,blur:0,fadeIn:0,fadeOut:1,gradient:0,density:2.21,scale:2.32,rotation:360,offsetX:-0.3,offsetY:0.6}};var Xc=to(function({speed:t=Ue.params.speed,frame:o=Ue.params.frame,colors:i=Ue.params.colors,colorBack:a=Ue.params.colorBack,angle1:r=Ue.params.angle1,angle2:n=Ue.params.angle2,length:u=Ue.params.length,edges:h=Ue.params.edges,blur:E=Ue.params.blur,fadeIn:p=Ue.params.fadeIn,fadeOut:T=Ue.params.fadeOut,density:w=Ue.params.density,gradient:v=Ue.params.gradient,fit:R=Ue.params.fit,scale:K=Ue.params.scale,rotation:L=Ue.params.rotation,originX:X=Ue.params.originX,originY:G=Ue.params.originY,offsetX:j=Ue.params.offsetX,offsetY:W=Ue.params.offsetY,worldWidth:ke=Ue.params.worldWidth,worldHeight:at=Ue.params.worldHeight,...nt}){let Xe={u_colors:i.map(Ot),u_colorsCount:i.length,u_colorBack:Ot(a),u_angle1:r,u_angle2:n,u_length:u,u_edges:h,u_blur:E,u_fadeIn:p,u_fadeOut:T,u_density:w,u_gradient:v,u_fit:Jt[R],u_scale:K,u_rotation:L,u_offsetX:j,u_offsetY:W,u_originX:X,u_originY:G,u_worldWidth:ke,u_worldHeight:at};return Ve(jt,{...nt,speed:t,frame:o,fragmentShader:wi,uniforms:Xe})},no);var pe={name:"Default",params:{...dt,speed:1,frame:0,scale:0.6,colorBack:"#000000",colors:["#0dc1fd","#d915ef","#ff3f2ecc"],roundness:0.25,thickness:0.1,margin:0,marginLeft:0,marginRight:0,marginTop:0,marginBottom:0,aspectRatio:"auto",softness:0.75,intensity:0.2,bloom:0.25,spots:4,spotSize:0.5,pulse:0.25,smoke:0.3,smokeSize:0.6}},Vu={name:"Circle",params:{...dt,aspectRatio:"square",scale:0.6,speed:1,frame:0,colorBack:"#000000",colors:["#0dc1fd","#d915ef","#ff3f2ecc"],roundness:1,margin:0,marginLeft:0,marginRight:0,marginTop:0,marginBottom:0,thickness:0,softness:0.75,intensity:0.2,bloom:0.45,spots:3,spotSize:0.4,pulse:0.5,smoke:1,smokeSize:0}},ku={name:"Northern lights",params:{...dt,speed:0.18,scale:1.1,frame:0,colors:["#4c4794","#774a7d","#12694a","#0aff78","#4733cc"],colorBack:"#0c182c",roundness:0,thickness:1,softness:1,margin:0,marginLeft:0,marginRight:0,marginTop:0,marginBottom:0,aspectRatio:"auto",intensity:0.1,bloom:0.2,spots:4,spotSize:0.25,pulse:0,smoke:0.32,smokeSize:0.5}},qu={name:"Solid line",params:{...dt,speed:1,frame:0,colors:["#81ADEC"],colorBack:"#00000000",roundness:0,thickness:0.05,margin:0,marginLeft:0,marginRight:0,marginTop:0,marginBottom:0,aspectRatio:"auto",softness:0,intensity:0,bloom:0.15,spots:4,spotSize:1,pulse:0,smoke:0,smokeSize:0}};var Gc=to(function({speed:t=pe.params.speed,frame:o=pe.params.frame,colors:i=pe.params.colors,colorBack:a=pe.params.colorBack,roundness:r=pe.params.roundness,thickness:n=pe.params.thickness,aspectRatio:u=pe.params.aspectRatio,softness:h=pe.params.softness,bloom:E=pe.params.bloom,intensity:p=pe.params.intensity,spots:T=pe.params.spots,spotSize:w=pe.params.spotSize,pulse:v=pe.params.pulse,smoke:R=pe.params.smoke,smokeSize:K=pe.params.smokeSize,margin:L,marginLeft:X=L??pe.params.marginLeft,marginRight:G=L??pe.params.marginRight,marginTop:j=L??pe.params.marginTop,marginBottom:W=L??pe.params.marginBottom,fit:ke=pe.params.fit,rotation:at=pe.params.rotation,scale:nt=pe.params.scale,originX:Xe=pe.params.originX,originY:xt=pe.params.originY,offsetX:Re=pe.params.offsetX,offsetY:qe=pe.params.offsetY,worldWidth:te=pe.params.worldWidth,worldHeight:ce=pe.params.worldHeight,...Ae}){let C={u_colorBack:Ot(a),u_colors:i.map(Ot),u_colorsCount:i.length,u_roundness:r,u_thickness:n,u_marginLeft:X,u_marginRight:G,u_marginTop:j,u_marginBottom:W,u_aspectRatio:bi[u],u_softness:h,u_intensity:p,u_bloom:E,u_spots:T,u_spotSize:w,u_pulse:v,u_smoke:R,u_smokeSize:K,u_noiseTexture:go(),u_fit:Jt[ke],u_rotation:at,u_scale:nt,u_offsetX:Re,u_offsetY:qe,u_originX:Xe,u_originY:xt,u_worldWidth:te,u_worldHeight:ce};return Ve(jt,{...Ae,speed:t,frame:o,fragmentShader:Ti,uniforms:C})},no);var Ea={Orb:ji,GradientASCII:hc,MagicRings:bc,Topography:Cc,SmokeRing:Bc,ColorPanels:Xc,PulsingBorder:Gc},el=(e,t,o)=>{return Uo(po(Ea[t],o),e),()=>Uo(null,e)};export{el as mount};
