"""Run locally with Xenova/paraphrase-multilingual-MiniLM-L12-v2 (tokenizer.json and
onnx/model_quantized.onnx saved as model.onnx). Requires tokenizers, onnxruntime, numpy.
Pass the directory for model files and intermediate arrays as the first argument."""
import sys, json, time
from pathlib import Path
work = Path(sys.argv[1])
sys.path.insert(0, str(work/"libs"))
import numpy as np
from tokenizers import Tokenizer
import onnxruntime as ort
root = Path(__file__).resolve().parents[1]
def read(path):
    return json.loads(path.read_text("utf8"))
def norm(x):
    return x / np.maximum(np.linalg.norm(x,axis=-1,keepdims=True),1e-8)
def encode(texts):
    tokenizer = Tokenizer.from_file(str(work/"tokenizer.json"))
    tokenizer.no_padding()
    tokenizer.enable_truncation(max_length=128)
    options = ort.SessionOptions()
    options.intra_op_num_threads = 5
    session = ort.InferenceSession(str(work/"model.onnx"), options, providers=["CPUExecutionProvider"])
    items = tokenizer.encode_batch(texts)
    order = sorted(range(len(items)),key=lambda i: len(items[i].ids))
    output = np.zeros((len(items),384), dtype=np.float32)
    start = time.time()
    for n in range(0,len(order),24):
        batch = order[n:n+24]
        ids = np.ones((len(batch),len(items[batch[-1]].ids)),dtype=np.int64)
        mask = np.zeros_like(ids)
        for j,i in enumerate(batch):
            size = len(items[i].ids)
            ids[j,:size] = items[i].ids
            mask[j,:size] = 1
        out = session.run(None,{"input_ids":ids,"attention_mask":mask,"token_type_ids":np.zeros_like(ids)})[0]
        output[batch] = (out*mask[:,:,None]).sum(1)/mask.sum(1)[:,None]
        if n%1200==0: print(n,len(items),round(time.time()-start,1),flush=True)
    return norm(output)
if __name__ == "__main__":
    verses = [v for i in range(1,67) for c in read(root/f"public/rv1909/{i}.json") for v in c]
    assert len(verses)==31102
    np.save(work/"verses.npy",encode(verses))
