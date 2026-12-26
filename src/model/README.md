# Sentence model

`minilm-int8.onnx` turns a line into numbers that capture its meaning, so similar lines can be
compared. It is [all-MiniLM-L6-v2](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2)
by the sentence-transformers project, licensed under
[Apache 2.0](https://www.apache.org/licenses/LICENSE-2.0).

Changed from the original: the weights were converted from 32-bit floats (90 MB) to 8-bit integers
(23 MB) with ONNX Runtime's `quantize_dynamic` (per channel). The source `onnx/model.onnx` has SHA-256
`6fd5d72fe4589f189f8ebc006442dbb529bb7ce38f8082112682524616046452`.

`vocab.txt` is the model's word list, one piece per line; the line number is the piece's id.
