#!/usr/bin/env python3
"""Template -> MDL. Usage: h2m.py in.html > out.mdl
<page name title layout url params class vars> <snippet name params> <layout name>
attrs: class, :class=expr, if=expr, @click=action, :x=expr, x=text with {{Path}}, html=..., name=
<for ds= tag=> repeat; <dv ds=>; <call s= (params)>; <mdl>raw</mdl>; <placeholder/>; text {{Path}} or {{Path|format}}"""
import re,sys
CONT={'div':None,'section':'Section','header':'Header','footer':'Footer','main':'Main','nav':'Nav','aside':'Aside','article':'Article'}
TXT={'span':None,'p':'Paragraph','h1':'H1','h2':'H2','h3':'H3','h4':'H4'}
NATIVE={'div','span','p','ul','ol','li','a','img','h1','h2','h3','h4','h5','h6'}
VOID={'img','br','hr','input','placeholder','call'}
def parse(src):
    i=0;root=('root',{},[]);st=[root]
    while i<len(src):
        if src.startswith('<!--',i): i=src.index('-->',i)+3;continue
        if src.startswith('</',i):
            j=src.index('>',i);t=src[i+2:j].strip();assert st[-1][0]==t,(t,st[-1][0],src[max(0,i-150):i+40]);st.pop();i=j+1;continue
        if src[i]=='<' and re.match(r'<[a-z]',src[i:i+2]):
            m=re.match(r'<([a-z0-9]+)',src[i:]);t=m.group(1);i+=m.end();at={}
            while True:
                m=re.match(r'\s*',src[i:]);i+=m.end()
                if src.startswith('/>',i): i+=2;cl=True;break
                if src[i]=='>': i+=1;cl=t in VOID;break
                m=re.match(r'([@:a-zA-Z0-9_-]+)(="([^"]*)")?',src[i:]);assert m,src[i:i+80];at[m.group(1)]=m.group(3) if m.group(2) else '';i+=m.end()
            n=(t,at,[]);st[-1][2].append(n)
            if t=='mdl': j=src.index('</mdl>',i);n[2].append(src[i:j]);i=j+6;continue
            if not cl: st.append(n)
            continue
        j=src.find('<',i+1); j=len(src) if j<0 else j
        st[-1][2].append(src[i:j]);i=j
    assert len(st)==1,st[-1][:2]
    return root[2]
ENT={'&lt;':'<','&gt;':'>','&amp;':'&','&nbsp;':'\u00a0','&quot;':'"'}
def unent(s):
    for k,v in ENT.items(): s=s.replace(k,v)
    return s
def q(s): return "'"+s.replace("'","''")+"'"
def tmpl(s):
    """-> (text, params)"""
    ps=[];out='';last=0
    for m in re.finditer(r'\{\{(.+?)\}\}',s):
        out+=s[last:m.start()].replace('{','{{').replace('}','}}');ps.append(m.group(1).strip());out+='{%d}'%len(ps);last=m.end()
    out+=s[last:].replace('{','{{').replace('}','}}')
    return out,ps
def par(ps): return '('+', '.join('{%d} = %s'%(i+1,p) for i,p in enumerate(ps))+')'
class G:
    def __init__(s): s.n=0;s.rep=0
    def nm(s,t,at):
        if 'name' in at: return at['name']
        s.n+=1;return f'{t}{s.n}'
    def common(s,at):
        r=[]
        if at.get('class'): r.append('Class: '+q(at['class']))
        if ':class' in at: r.append('DynamicClasses: '+unent(at[':class']))
        if at.get('style') and 'hel' not in at: r.append('Style: '+q(at['style']))
        if 'if' in at: r.append('Visible: '+unent(at['if']))
        return r
    def text(s,raw,ind,cls=None,at=None,rm=None):
        t,ps=tmpl(unent(raw))
        if re.fullmatch(r'\w+(\.\w+)+',t): ps=[q(t)];t='{1}'  # mxcli reads a bare a.b as an attribute path
        r=['Content: '+q(t)]
        if ps: r.append('ContentParams: '+par(ps))
        if rm: r.append('RenderMode: '+rm)
        if at: r+=s.common(at)
        return [f"{ind}DYNAMICTEXT {s.nm('txt',at or {})} ({', '.join(r)})"]
    def kids(s,ch,ind):
        o=[]
        for k,c in enumerate(ch):
            if isinstance(c,str):
                if not c.strip():
                    if '\n' not in c and 0<k<len(ch)-1: o+=s.text('\u0020',ind)
                    continue
                c=re.sub(r'\s*\n\s*',' ',c) if '\n' in c else c
                if k==0: c=c.lstrip(' ') if c.startswith(' ') else c
                o+=s.text(c,ind)
            else: o+=s.node(c,ind)
        return o
    def node(s,n,ind):
        t,at,ch=n;I=ind+'  '
        if t=='mdl': return [ind+l for l in ch[0].strip('\n').split('\n')]
        if t=='placeholder': return [f"{ind}PLACEHOLDER {at.get('name','Main')}"]
        if t=='call':
            p=at.get('p');return [f"{ind}SNIPPETCALL {s.nm('snip',at)} (Snippet: {at['s']}"+(f", Params: ({p})" if p else '')+')']
        if t=='dv':
            sv=s.rep;s.rep=0
            r=['DataSource: '+unent(at['ds'])]+s.common({**at,'class':(at.get('class','')+' dc').strip()})
            o=[f"{ind}DATAVIEW {s.nm('dv',at)} ({', '.join(r)}) {{"]+s.kids(ch,I)+[ind+'}'];s.rep=sv;return o
        if t=='vis':  # invisible wrapper
            return [f"{ind}CONTAINER {s.nm('vis',at)} ({', '.join(s.common({**at,'class':'dc'}))}) {{"]+s.kids(ch,I)+[ind+'}']
        special=[k for k in at if k not in('class',':class','if','name','style') and not k=='@click']
        if t=='for': return s.hel(at.get('tag','div'),at,ch,ind,True)
        if t in CONT and not special and '@click' not in at:
            r=s.common(at)
            if CONT[t]: r.append('RenderMode: '+CONT[t])
            k=s.kids(ch,I)
            return [f"{ind}CONTAINER {s.nm(t,at)}"+(f" ({', '.join(r)})" if r else '')+' {']+k+[ind+'}']
        if t in TXT and not special and '@click' not in at and all(isinstance(c,str) for c in ch) and ch:
            return s.text(re.sub(r'\s*\n\s*',' ',''.join(ch)),ind,at=at,rm=TXT[t])
        return s.hel(t,at,ch,ind,False)
    def hel(s,t,at,ch,ind,rep):
        I=ind+'  ';r=[]
        if t in NATIVE: r.append(f"tagName: '{t}'")
        else: r+=["tagName: '__customTag__'",f"tagNameCustom: '{t}'"]
        R='Repeat' if rep else ''
        if rep: r+=['tagUseRepeat: true','tagContentRepeatDataSource: '+unent(at['ds'])]
        body=[]
        if 'html' in at:
            tx,ps=tmpl(unent(at['html']));k='tagContent'+R+'HTML'
            r+=["tagContentMode: 'innerHTML'",f"{k}: {q(tx)}"]
            if ps: r.append(f"{k}Params: {par(ps)}")
        elif t not in VOID: r.append("tagContentMode: 'container'")
        cm={k:v for k,v in at.items() if k in(':class','if') or (k in('class','style') and not rep or k in('class','style'))}
        r+=s.common(cm)
        for k,v in at.items():
            if k in('class',':class','if','name','style','ds','tag','html'): continue
            s.n+=1
            if k.startswith('@'):
                ev,*mods=k[1:].split('-');ev={'click':'onClick','blur':'onBlur','keydown':'onKeyDown','submit':'onSubmit','load':'onLoad','error':'onError','change':'onChange'}.get(ev,ev)
                x=[f"eventName: '{ev}'",f"eventAction{R}: {unent(v)}"]
                if 'bubble' in mods: x.append('eventStopPropagation: false')
                if 'nodef' in mods: x.append('eventPreventDefault: false')
                body.append(f"{I}event ev{s.n} ({', '.join(x)})")
            elif k.startswith(':'):
                body.append(f"{I}attribute at{s.n} (attributeName: '{k[1:]}', attributeValueType: 'expression', attributeValueExpression{R}: {q(unent(v))})")
            else:
                tx,ps=tmpl(unent(v));K='attributeValueTemplate'+R
                if ps: body.append(f"{I}attribute at{s.n} (attributeName: '{k}', attributeValueType: 'template', {K}: {q(tx)}, {K}Params: {par(ps)})")
                else: body.append(f"{I}attribute at{s.n} (attributeName: '{k}', attributeValueType: 'expression', attributeValueExpression{R}: {q(q(unent(v)))})")
        if 'html' not in at:
            k=s.kids(ch,I+'  ')
            if k: 
                s.n+=1;body+=[f"{I}tagcontent{R.lower()}container c{s.n} {{"]+k+[I+'}']
        return [f"{ind}HTMLELEMENT {s.nm(t if t!='for' else 'rep',at)} ({', '.join(r)})"+((' {') if body else '')]+body+([ind+'}'] if body else [])
def main():
    src=open(sys.argv[1]).read();out=['mdl 1;']
    for n in parse(src):
        if isinstance(n,str): continue
        t,at,ch=n;g=G()
        if t=='mdl': out.append(ch[0].strip());continue
        hd=[]
        if 'params' in at: hd.append('Params: ('+at['params']+')')
        if 'vars' in at: hd.append('Variables: ('+unent(at['vars'])+')')
        if t=='page':
            hd+=['Title: '+q(unent(at['title'])),'Layout: '+at.get('layout','Storefront.App')]
            if 'url' in at: hd.append('Url: '+q(at['url']))
            if at.get('class'): hd.append('Class: '+q(at['class']))
            if at.get('popup'): hd.append(at['popup'])
        if t=='layout': hd=["layouttype: 'Responsive'"]+([f"class: {q(at['class'])}"] if at.get('class') else [])
        doc=f"/** {at['doc']} */\n" if 'doc' in at else ''
        out.append(f"{doc}CREATE OR MODIFY {t.upper()} {at['name']}"+(f" FOLDER '{at['folder']}'" if 'folder' in at else '')+(f" (\n  {(','+chr(10)+'  ').join(hd)}\n)" if hd else '')+' {')
        out+=g.kids(ch,'  ');out.append('};')
        if 'grant' in at and t=='page': out.append(f"GRANT VIEW ON PAGE {at['name']} TO {at['grant']};")
    print('\n'.join(out))
main()
