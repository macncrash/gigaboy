import os, sys
sys.path.insert(0, os.path.dirname(__file__))
import _spike_char
KIND = 'skinned'


def build(ctx):
    _spike_char.character(1.25, head_scale=1.25)
