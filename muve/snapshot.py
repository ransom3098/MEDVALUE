"""Validate the May 2025 SQLite snapshot and optionally rebuild the local classifier."""
from pathlib import Path
from contextlib import closing
from math import isclose
import sqlite3, json, argparse, re
HERE = Path(__file__).resolve().parent
DB = HERE.parent / 'work/Database/medvalue.db'
DATE = '2025-05'
VIEWS = {
    'national': 'vw_national_summary',
    'boards': 'vw_icb_analysis',
    'products': 'vw_presentation_analysis',
    'qa': 'vw_data_quality',
    'base': 'vw_budget_baseline'
}

def require(ok, msg):
    if not ok:
        raise ValueError(msg)

def data(dbfile):
    with closing(sqlite3.connect(dbfile.resolve().as_uri()+'?mode=ro', uri=True)) as db:
        db.execute('PRAGMA query_only=ON')
        db.row_factory = sqlite3.Row
        db.execute('BEGIN')
        raw = {}
        for key, view in VIEWS.items():
            # Names are application constants. No visitor query reaches SQLite.
            rows = db.execute(f'SELECT * FROM {view} WHERE YEAR_MONTH=?', (DATE,)).fetchall()
            require(len(rows)==dict(boards=42,products=4).get(key,1), f'Unexpected size for {view}')
            raw[key] = [dict(x) for x in rows]
        db.rollback()
    n,q,base = (raw[k][0] for k in ('national','qa','base'))
    boards,products = raw['boards'],raw['products']
    require([n[k] for k in ('total_records','total_items','total_tablets')]==[32561,884007,25729068], 'Wrong release')
    require(round(n['total_nic'],2)==33622881.4 and round(n['total_actual_cost'],5)==31855877.04455,'Costs differ')
    require(len({r['ICB_CODE'] for r in boards})==42 and all(re.fullmatch('Q[A-Z0-9]{2}',r['ICB_CODE']) for r in boards),'Check board codes')
    require({r['BNF_PRESENTATION_CODE'] for r in products}=={'0601023AGAAABAB','0601023AGAAAAAA','0601023AGBBABAB','0601023AGBBAAAA'},'Check medicine scope')
    for k in ('items','tablets','actual_cost','nic','records'):
        require(isclose(sum(r[k] for r in products),n['total_'+k],abs_tol=1e-5,rel_tol=0),k)
    require([q[k] for k in ('total_records','unidentified','missing_icb','unassigned_items','missing_postcode','quantity_exceptions')]==[32561,32,6,17,38,0],'Quality totals differ')
    totals=[sum(r['total_'+k] for r in boards) for k in ('items','tablets','nic','actual_cost')]
    require(totals[:2]==[883990,25728627] and [round(v,2) for v in totals[2:]]==[33622305.1,31855325.88],'Board totals differ')
    require(totals[0]+q['unassigned_items']==n['total_items'],'Assignment gap')
    require(base['monthly_cost']==n['total_actual_cost'] and base['monthly_items']==n['total_items'],'Check baseline')
    for r in boards:
        require(isclose(r['benchmark'],totals[2]/totals[0]) and isclose(r['variance_ratio'],r['total_nic']/r['total_items']/r['benchmark']-1),'Check board variance')
    def short(name):
        name=name.removeprefix('NHS ').removesuffix(' INTEGRATED CARE BOARD').title()
        return re.sub(r'\b(And|Of|The)\b',lambda m:m[0].lower(),name)
    return dict(month=DATE, national=n, qa=q, baseline=base['monthly_cost'],
        boards=[dict(code=b['ICB_CODE'],name=short(b['ICB_NAME']),items=b['total_items'],tablets=b['total_tablets'],nic=b['total_nic'],cost=b['total_actual_cost']) for b in boards],
        products=[dict(name=p['BNF_PRESENTATION_NAME'],items=p['items'],tablets=p['tablets'],nic=p['nic'],cost=p['actual_cost']) for p in products])

def train():
    from sklearn.feature_extraction.text import CountVectorizer
    from sklearn.linear_model import LogisticRegression
    # Small supervised classifier. Only fixed intents are possible. No medical training data.
    examples=json.loads((HERE/'examples.json').read_text())
    samples=[(phrase,intent) for intent,phrases in examples.items() for phrase in phrases]
    v=CountVectorizer(token_pattern=r'[a-z0-9]+',binary=True)
    x=v.fit_transform([s for s,_ in samples])
    model=LogisticRegression(C=6,max_iter=500,random_state=0,class_weight='balanced').fit(x,[y for _,y in samples])
    return dict(words=list(v.get_feature_names_out()),labels=model.classes_.tolist(),weights=model.coef_.round(6).tolist(),bias=model.intercept_.round(6).tolist())

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--db',type=Path,default=DB)
    parser.add_argument('--rebuild',action='store_true', help='Retrain and replace the snapshot in calculator.js')
    args=parser.parse_args()
    snapshot=data(args.db)
    file=HERE/'calculator.js'
    prefix='const [data,model]='
    head,tail=file.read_text(encoding='utf-8').split(prefix,1)
    (saved,_),end=json.JSONDecoder().raw_decode(tail)
    if not args.rebuild:
        require(saved==snapshot, 'SQLite differs from the MUVE snapshot. Review the release.')
        print('May 2025 snapshot matches the SQLite views.')
        return
    embed=json.dumps([snapshot,train()],separators=(',',':'),allow_nan=False).replace('<',r'\u003c')
    file.write_text(head+prefix+embed+tail[end:],encoding='utf-8')
    print('Updated calculator.js. Run the Node tests before release.')


if __name__=='__main__':
    main()
