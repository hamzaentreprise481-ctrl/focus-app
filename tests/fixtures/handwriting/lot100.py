"""100 copies FICTIVES (25 élèves inventés x 4 évaluations, niveaux A à E) avec leur vérité terrain.

  python3 tests/fixtures/handwriting/lot100.py <dossier-polices-woff> <dossier-sortie>
"""
import sys, json, random, zlib
from pathlib import Path
from multiprocessing import Pool
import numpy as np
from PIL import Image, ImageFilter
R=Path(__file__).resolve().parent; sys.path.insert(0,str(R)); sys.dont_write_bytecode=True
import generate as g
OUT=Path(sys.argv[2]); FONTS=Path(sys.argv[1]); (OUT/'images').mkdir(parents=True,exist_ok=True)
spec=json.loads((R/'spec.json').read_text())
EQ=["MATH.ALG.EQUATION_PREMIER_DEGRE","MATH.ALG.EQUATIONS","MATH.ALG.CALCUL_LITTERAL_ELEMENTAIRE","MATH.ALG.DISTRIBUTIVITE"]
ID=["MATH.ALG.IDENTITES","MATH.ALG.DISTRIBUTIVITE","MATH.ALG.CALCUL_LITTERAL_ELEMENTAIRE"]
FR=["MATH.NUM.FRACTIONS.OPERATIONS"]
FA=["MATH.ALG.FACTORISATION_SIMPLE","MATH.ALG.IDENTITES"]
def ok(*l): return dict(lines=list(l),f=1,o="no_error")
def er(n,*l,ann="",f=0,t=("concept","methode","calcul","raisonnement")): return dict(lines=list(l),f=f,o="error",n=n,t=list(t),ann=ann)
def inc(*l,f=.5): return dict(lines=list(l),f=f,o="incomplete")
NONE=dict(lines=[],f=0,o="no_answer")
B={}
B["E1"]={
"Q1":[ok("A = 3x + 12"),ok("A = 3 × x + 3 × 4","A = 3x + 12"),ok("~~A = 3x + 4~~","A = 3x + 12"),er(ID,"A = 3x + 4",ann="distribue !"),er(ID,"A = 3x + 7",ann="3 × 4 ?"),NONE],
"Q2":[ok("B = x^2 + 10x + 25"),ok("B = x^2 + 2 × x × 5 + 25","B = x^2 + 10x + 25"),er(ID,"B = x^2 + 25",ann="double produit"),er(ID,"B = x^2 + 5x + 25",f=.5),er(ID,"B = 2x + 10"),inc("B = (x + 5)(x + 5) =")],
"Q3":[ok("[[2/3]] + [[1/4]] = [[8/12]] + [[3/12]] = [[11/12]]"),ok("~~[[3/7]]~~","[[8/12]] + [[3/12]] = [[11/12]]"),er(FR,"[[2/3]] + [[1/4]] = [[3/7]]",ann="non !"),er(FR,"[[2/3]] + [[1/4]] = [[3/12]]"),er(FR,"[[8/12]] + [[3/12]] = [[12/12]] = 1",ann="calcul",f=.5),inc("[[2/3]] + [[1/4]] = [[8/12]] +"),NONE],
"Q4":[ok("4x = 20","x = 5"),ok("4x − 7 = 13","4x = 13 + 7 = 20","x = 5"),er(EQ,"4x = 13 − 7","4x = 6","x = [[3/2]]",ann="signe"),er(EQ,"4x = 20","x = 20 − 4 = 16"),er(EQ,"4x = 20","x = 4",ann="calcul !",f=.5),inc("4x − 7 = 13","4x = 20")],
"Q5":[ok("C = (x − 3)(x + 3)"),ok("C = x^2 − 3^2","C = (x − 3)(x + 3)"),er(FA,"C = (x − 3)^2"),er(FA,"C = (x − 9)(x + 9)"),er(FA,"C = x(x − 9)"),NONE]}
B["E2"]={
"Q1":[ok("D = 4x^2 + 4x + 1"),ok("D = (2x)^2 + 2 × 2x × 1 + 1","D = 4x^2 + 4x + 1"),er(ID,"D = 4x^2 + 1",ann="et 2ab ?"),er(ID,"D = 2x^2 + 4x + 1",ann="(2x)^2 ?",f=.5),er(ID,"D = 4x^2 + 2x + 1",f=.5),NONE],
"Q2":[ok("3x − 6 = 9","3x = 15","x = 5"),ok("x − 2 = 3","x = 5"),er(EQ,"3x − 2 = 9","3x = 11","x = [[11/3]]",ann="distribue"),er(EQ,"3x − 6 = 9","3x = 3","x = 1",ann="signe"),inc("3x − 6 = 9","3x = 15")],
"Q3":[ok("[[5/6]] − [[2/6]] = [[3/6]] = [[1/2]]"),er(FR,"[[5/6]] − [[1/3]] = [[4/3]]",ann="non !"),er(FR,"[[5/6]] − [[1/3]] = [[4/6]] = [[2/3]]"),dict(lines=["[[5/6]] − [[2/6]] = [[3/6]]"],f=.5,o=["incomplete","error","no_error"],n=FR,t=["calcul","methode","representation","raisonnement"],ann="simplifie"),NONE],
"Q4":[ok("x = 4 ou x = −4"),ok("x^2 − 16 = 0","(x − 4)(x + 4) = 0","x = 4 ou x = −4"),dict(lines=["x = 4"],f=.5,o=["incomplete","error"],n=["MATH.ALG.CARRE_EQUATION","MATH.ALG.RACINES"],t=["concept","raisonnement","methode"],ann="et −4 ?"),er(["MATH.ALG.CARRE_EQUATION","MATH.ALG.RACINES"]+EQ,"x = 16 ÷ 2 = 8"),NONE]}
B["E3"]={
"Q1":[ok("A(x) = (x + 3)^2","A(x) = x^2 + 6x + 9"),ok("(x + 3)(x + 3) = x^2 + 3x + 3x + 9","A(x) = x^2 + 6x + 9"),er(ID,"A(x) = x^2 + 9",ann="double produit"),er(ID,"A(x) = 4(x + 3) = 4x + 12",ann="c'est le périmètre"),er(ID,"A(x) = x^2 + 3x + 9",f=.5),inc("A(x) = (x + 3)^2")],
"Q2":[ok("A(2) = 5^2 = 25 cm^2"),ok("(2 + 3)^2 = 25","L'aire vaut 25 cm^2"),er(ID+["MATH.NUM.PUISSANCES"],"A(2) = 5^2 = 10",ann="5^2 = 5 × 5"),er(ID,"A(2) = 2 + 3 = 5 cm",ann="et le carré ?"),NONE],
"Q3":[ok("4x + 12 = 28","4x = 16 donc x = 4"),ok("28 ÷ 4 = 7","x = 7 − 3 = 4"),er(EQ,"4x + 3 = 28","4x = 25","x = 6,25",ann="distribue"),er(EQ,"4x + 12 = 28","4x = 40","x = 10",ann="signe"),inc("4x + 12 = 28","4x = 16"),NONE]}
spec["assessments"]["E4"]={"title":"Évaluation 4 — Révisions : calcul et équations","date":"2026-11-16","questions":[
{"key":"Q1","label":"1)","prompt":"Développer et réduire E = 2(x + 3) + 5x.","correction":"E = 2x + 6 + 5x = 7x + 6","maxPoints":2,"notions":["MATH.ALG.DISTRIBUTIVITE"]},
{"key":"Q2","label":"2)","prompt":"Développer F = (x − 4)².","correction":"F = x² − 8x + 16","maxPoints":2,"notions":["MATH.ALG.IDENTITES"]},
{"key":"Q3","label":"3)","prompt":"Calculer 3/5 × 10/9 et donner le résultat sous forme irréductible.","correction":"3/5 × 10/9 = 30/45 = 2/3","maxPoints":2,"notions":["MATH.NUM.FRACTIONS.OPERATIONS"]},
{"key":"Q4","label":"4)","prompt":"Résoudre l'équation 5x + 2 = 3x + 10.","correction":"2x = 8 donc x = 4","maxPoints":2,"notions":["MATH.ALG.EQUATION_PREMIER_DEGRE"]},
{"key":"Q5","label":"5)","prompt":"Factoriser G = 6x + 18.","correction":"G = 6(x + 3)","maxPoints":2,"notions":["MATH.ALG.FACTORISATION_SIMPLE"]}]}
FA2=["MATH.ALG.FACTORISATION_SIMPLE","MATH.ALG.DISTRIBUTIVITE"]
B["E4"]={
"Q1":[ok("E = 2x + 6 + 5x","E = 7x + 6"),er(ID,"E = 2x + 3 + 5x = 7x + 3",ann="distribue"),er(ID,"E = 7x + 6 = 13x",ann="impossible",f=.5),inc("E = 2x + 6 + 5x"),NONE],
"Q2":[ok("F = x^2 − 8x + 16"),ok("F = x^2 − 2 × x × 4 + 4^2","F = x^2 − 8x + 16"),er(ID,"F = x^2 − 16",ann="identité ?"),er(ID,"F = x^2 + 8x + 16",ann="signe",f=.5),er(ID,"F = x^2 − 8x − 16",ann="signe",f=.5)],
"Q3":[ok("[[3/5]] × [[10/9]] = [[30/45]] = [[2/3]]"),er(FR,"[[3/5]] × [[10/9]] = [[27/50]]",ann="non !"),er(FR,"[[3/5]] × [[10/9]] = [[13/14]]"),dict(lines=["[[3/5]] × [[10/9]] = [[30/45]]"],f=.5,o=["incomplete","error","no_error"],n=FR,t=["calcul","methode","representation","raisonnement"],ann="simplifie"),NONE],
"Q4":[ok("5x − 3x = 10 − 2","2x = 8","x = 4"),er(EQ,"8x = 12","x = [[12/8]] = [[3/2]]",ann="signe"),er(EQ,"2x = 12","x = 6",ann="signe",f=.5),er(EQ,"2x = 8","x = 8 − 2 = 6",f=.5),inc("5x − 3x = 10 − 2","2x = 8")],
"Q5":[ok("G = 6(x + 3)"),ok("G = 6 × x + 6 × 3 = 6(x + 3)"),er(FA2,"G = 6(x + 18)",ann="vérifie"),er(FA2,"G = 24x",ann="non"),dict(lines=["G = 3(2x + 6)"],f=.5,o=["incomplete","error","no_error"],n=FA2,t=["methode","calcul","raisonnement","concept"],ann="à finir"),NONE]}
NAMES="Aya Benali|Tom Lefèvre|Manon Girard|Yanis Cherif|Emma Rousseau|Noah Dubois|Jade Fontaine|Ilyes Mansouri|Camille Perrin|Louis Marchand|Sarah Cohen|Enzo Martinez|Lina Haddad|Maxime Colin|Zoé Renaud|Adam Diallo|Clara Vidal|Rayan Kaci|Juliette Barbier|Théo Masson|Nour Saïdi|Paul Leclerc|Anaïs Guérin|Mehdi Ouali|Rose Chevalier".split("|")
spec["students"]={f"L{i+1:02d}":{"name":n,"profile":"fictif"} for i,n in enumerate(NAMES)}
# niveaux : 12 A, 26 B, 32 C, 20 D, 10 E
lv=["A"]*12+["B"]*26+["C"]*32+["D"]*20+["E"]*10
random.Random(20261223).shuffle(lv)
jobs=[]
for ei,e in enumerate(["E1","E2","E3","E4"]):
    for si in range(25):
        i=ei*25+si; s=f"L{si+1:02d}"; level=lv[i]; r=random.Random(9000+i)
        ability=(si*7%25)/25   # même élève = même niveau sur les 4 évaluations
        ans={}
        for q in spec["assessments"][e]["questions"]:
            bank=B[e][q["key"]]; good=[b for b in bank if b["o"]=="no_error"]; bad=[b for b in bank if b["o"]!="no_error"]
            b=r.choice(good if r.random()<0.3+0.6*ability else bad)
            pts=b["f"]*q["maxPoints"]
            ex={"outcome":b["o"]}
            if b.get("n"): ex.update(errorTypes=b["t"],notions=b["n"])
            import re
            cr=[g.plain(x) for l in b["lines"] for x in re.findall(r"~~(.+?)~~",l)]
            lines=[l for l in b["lines"]]
            ans[q["key"]]=dict(lines=lines,points=("%g"%pts).replace(".",","),annotation=b.get("ann","") ,expect=ex,crossedOut=cr,_p=pts)
        if level=="E":
            ks=[k for k in ans if ans[k]["lines"]]; r.shuffle(ks)
            for k in ks[:2]:
                a=ans[k]; j=len(a["lines"])-1; L=a["lines"][j]
                if "~~" in L: continue
                a["hidden"]=[g.plain(L)]; a["lines"]=a["lines"][:j]+["!!"+L+"!!"]
                a["expect"]={"outcome":["illegible","insufficient_evidence","incomplete"]+([] if j==0 else ["no_error","error"]),"legibility":"illegible" if j==0 else "partial"}
        mx=sum(q["maxPoints"] for q in spec["assessments"][e]["questions"])
        sc=round(sum(a.pop("_p") for a in ans.values())/mx*40)/2
        jobs.append(dict(id=f"{e}-{s}-{level}",assessment=e,student=s,level=level,seed=50000+i,score=("%g"%sc).replace(".",",")+"/20",answers=ans,quirk=None))
for n,qk in {7:"rot90",31:"rot180",44:"dark",58:"nomark",63:"nomark",81:"rot90",96:"nomark"}.items(): jobs[n]["quirk"]=qk
def run(c):
    r=random.Random(c["seed"]); cc=dict(c)
    if c["quirk"]=="nomark": cc["score"]=None; cc["answers"]={k:{**v,"points":None,"annotation":""} for k,v in c["answers"].items()}
    page,gt,st=g.write_copy(spec,cc,FONTS,c["level"],r)
    img=g.photograph(page,c["level"],r,c["seed"])
    if c["quirk"]=="rot90": img=img.rotate(90,expand=True)
    if c["quirk"]=="rot180": img=img.rotate(180,expand=True)
    if c["quirk"]=="dark": img=Image.fromarray(np.clip(np.asarray(img,np.float32)*.5,0,255).astype(np.uint8))
    if max(img.size)>2000:
        k=2000/max(img.size); img=img.resize((int(img.size[0]*k),int(img.size[1]*k)),Image.LANCZOS)
    img.save(OUT/'images'/f"{c['id']}.jpg","JPEG",quality=72)
    return dict(id=c["id"],assessment=c["assessment"],student=c["student"],studentName=st["name"],level=c["level"],score=cc["score"],image=f"images/{c['id']}.jpg",kind="lot100",quirk=c["quirk"],questions=gt)
if __name__=="__main__":
    with Pool(2) as p: m=p.map(run,jobs,chunksize=2)
    (OUT/'manifest.json').write_text(json.dumps({"copies":m},ensure_ascii=False,indent=1))
    (OUT/'spec.json').write_text(json.dumps(spec,ensure_ascii=False,indent=1))
    print(len(m))
