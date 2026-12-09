"""Prepara il notebook SFT, merge BF16 e PTQ dal tutorial Google fissato per commit e SHA-256."""
import argparse
import ast
import hashlib
import json
import shlex
import urllib.request
from pathlib import Path

UPSTREAM="311b0458271d1b632995b1167ac7475741ed8415"
URL=f"https://raw.githubusercontent.com/google-health/medgemma/{UPSTREAM}/notebooks/fine_tune_text_and_convert_to_litert_lm.ipynb"
SHA="d5cee51cc192df9ca76a49af1c00be265beff735d6b4f5770495a8f6cdd7003f"
BASE_REV="394ee9f08c07a240872abc64a7b63e0bb8cbc13b"
HERE=Path(__file__).resolve().parent

def make(args):
    raw=args.upstream.read_bytes() if args.upstream else urllib.request.urlopen(URL,timeout=30).read()
    if hashlib.sha256(raw).hexdigest()!=SHA:
        raise ValueError("Tutorial Google con impronta diversa")
    template=json.loads(raw)
    def source(i):
        return "".join(template["cells"][i]["source"])
    cells=[]
    def add(code):
        # Le uniche direttive IPython sono le installazioni originali del tutorial.
        ast.parse("\n".join("pass" if line.startswith("!") else line for line in code.splitlines()))
        cells.append({"cell_type":"code","id":f"iso-{len(cells)}","execution_count":None,"metadata":{},"outputs":[],"source":code.splitlines(True)})
    def section(a,b):
        if a not in b:
            raise ValueError("Struttura del tutorial inattesa")
        return b.index(a)
    out=args.run.resolve()
    data=args.dataset.resolve()
    if not (data/"manifest.json").is_file() or args.steps<1:
        raise ValueError("Dataset o numero di passi non valido")
    out.mkdir(parents=True,exist_ok=False)
    add(f"""from pathlib import Path
import os, sys, json, shutil, gc, subprocess
RUN=Path({str(out)!r})
DATASET=Path({str(data)!r})
sys.path.insert(0,{str(HERE)!r})
from evaluate import records, write_report
os.environ.update(HF_HUB_DISABLE_TELEMETRY='1', WANDB_DISABLED='true', SOURCE_DATE_EPOCH='1796774400', LITERT_LM_CLEANUP_MERGED_HF_AFTER_EXPORT='0')
if any((RUN/n).exists() for n in ('adapter','merged','litert')):
    raise FileExistsError('Scegli una nuova cartella per la nuova esecuzione.')
""")
    install=source(2)
    if args.constraints:
        constraint=args.constraints.resolve()
        if not constraint.is_file():
            raise ValueError("File di vincoli assente")
        install=f"os.environ['PIP_CONSTRAINT']={str(constraint)!r}\n"+install
    install="\n".join("subprocess.run([sys.executable, '-m', 'pip']+"+repr(shlex.split(line[5:]))+",check=True)" if line.startswith("!pip ") else line for line in install.splitlines())
    add(install)
    add(f"""import torch
from datasets import Dataset
from huggingface_hub import snapshot_download
from transformers import set_seed
set_seed(4702)
if not (torch.cuda.is_available() and torch.cuda.is_bf16_supported()):
    raise RuntimeError('La ricetta ufficiale richiede una GPU CUDA con BF16.')
MODEL_ID=snapshot_download('google/medgemma-2-E4B-it',revision={BASE_REV!r})
TRAINER_MODE='SFT'
USE_4BIT_QLORA={args.qlora!r}
MERGE_QLORA_DEQUANTIZED_BASE=True
ENABLE_THINKING=False
MAX_STEPS={args.steps}
LEARNING_RATE=2e-4
PER_DEVICE_BATCH_SIZE=1
GRADIENT_ACCUMULATION_STEPS=4
OUTPUT_ADAPTER_DIR=str(RUN/'adapter')
MERGED_MODEL_DIR=str(RUN/'merged')
LITERTLM_OUTPUT_DIR=str(RUN/'litert')
training=records(DATASET,'train')
validation=records(DATASET,'validation')
train_dataset=Dataset.from_list([{{'messages':r['messages']}} for r in training])
val_dataset=Dataset.from_list([{{'messages':r['messages']}} for r in validation])
(RUN/'pip-freeze.txt').write_text(subprocess.check_output([sys.executable,'-m','pip','freeze'],text=True))
(RUN/'splits.json').write_bytes((DATASET/'manifest.json').read_bytes())""")
    cfg=source(4);add(cfg[section("def _ensure_vision_rmsnorm",cfg):section("def _has_hf_checkpoint",cfg)])
    load=source(10)
    add(load[:section("@torch.inference_mode()",load)]+load[section("processor = AutoProcessor.",load):section("baseline_df =",load)])
    add("""@torch.inference_mode()
def measure_model(model, name):
    model.eval()
    def predict(messages):
        text=render_gemma4_chat(processor,messages,add_generation_prompt=True,enable_thinking=False)
        inputs=processor.tokenizer(text,return_tensors='pt',add_special_tokens=False).to(model.device)
        result=model.generate(**inputs,max_new_tokens=384,do_sample=False)
        return processor.tokenizer.decode(result[0,inputs.input_ids.shape[1]:],skip_special_tokens=True).strip()
    print(write_report(RUN/(name+'.json'),validation,predict,name))
measure_model(base_model,'base-validation')
base_model.train()""")
    sft=source(12)
    sft=sft.replace("    target_modules=_lm_target_modules or None,", "    target_modules=_lm_target_modules,")
    sft=sft.replace("lora_config = LoraConfig(", "assert _lm_target_modules, 'Proiezioni linguistiche assenti'\nlora_config = LoraConfig(")
    check_weights="""import hashlib
def adapter_digest(model):
    h=hashlib.sha256()
    names=[]
    for name,p in sorted(model.named_parameters()):
        if 'lora_' in name and p.requires_grad:
            h.update(name.encode())
            h.update(p.detach().cpu().contiguous().view(torch.uint8).numpy().tobytes())
            names.append(name)
    if not names:
        raise RuntimeError('Nessun parametro LoRA addestrabile.')
    return {'sha256':h.hexdigest(),'tensori':len(names)}
before=adapter_digest(trainer.model)
trainer.train()
after=adapter_digest(trainer.model)
if before==after:
    raise RuntimeError('I tensori LoRA non sono cambiati.')
(RUN/'modifica-pesi.json').write_text(json.dumps({'prima':before,'dopo':after},indent=2))
"""
    section("trainer.train()",sft)
    add(sft.replace("trainer.train()",check_weights))
    add("measure_model(trainer.model,'adapter-validation')")
    add(source(16))
    conversion=source(18)
    conversion=conversion[:section("  # Quick on-device CPU smoke test",conversion)]
    conversion=conversion.replace("CACHE_LENGTH = 2048","CACHE_LENGTH = 8192")
    add(conversion)
    add("""import hashlib
path=Path(LITERTLM_OUTPUT_DIR)/'model.litertlm'
with path.open('rb') as f:
    digest=hashlib.file_digest(f,'sha256').hexdigest()
(RUN/'bundle.json').write_text(json.dumps({'sha256':digest,'bytes':path.stat().st_size,'base_revision':"""+repr(BASE_REV)+""",'dataset':json.loads((RUN/'splits.json').read_text()),'adattamento':'SFT testuale, LoRA','quantizzazione':QUANTIZATION_RECIPE},indent=2))
print('Bundle esportato. Confrontare entrambi i bundle sul test separato e sul dispositivo prima della distribuzione.')""")
    nb={"nbformat":4,"nbformat_minor":5,"metadata":{"kernelspec":{"name":"python3","display_name":"Python 3","language":"python"}},"cells":cells}
    (out/"specializzazione.ipynb").write_text(json.dumps(nb,ensure_ascii=False,indent=1))
    print(out/"specializzazione.ipynb")

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("dataset",type=Path);p.add_argument("run",type=Path)
    p.add_argument("--steps",type=int,default=40);p.add_argument("--qlora",action="store_true");p.add_argument("--upstream",type=Path)
    p.add_argument("--constraints",type=Path,help="Vincoli pip dal pip-freeze di una precedente esecuzione valida")
    make(p.parse_args())
if __name__=="__main__":
    main()
