#!/usr/bin/env python3
"""Decode the three pinned, generated RGB PNG test images (not a product codec)."""
import struct,zlib

def decode(data):
    assert data[:8]==b'\x89PNG\r\n\x1a\n'
    p=8;compressed=[];width=height=None
    while p<len(data):
        size=struct.unpack_from('>I',data,p)[0];kind=data[p+4:p+8];chunk=data[p+8:p+8+size];crc=struct.unpack_from('>I',data,p+8+size)[0];assert zlib.crc32(kind+chunk)==crc
        if kind==b'IHDR':
            width,height,depth,color,compression,filtering,interlace=struct.unpack('>IIBBBBB',chunk)
            assert depth==8 and color in [2,6] and compression==filtering==interlace==0
            channels=3 if color==2 else 4
        elif kind==b'IDAT':compressed.append(chunk)
        elif kind==b'IEND':break
        p+=size+12
    source=zlib.decompress(b''.join(compressed));stride=width*channels;assert len(source)==height*(stride+1)
    output=bytearray();previous=bytearray(stride);p=0
    def paeth(a,b,c):
        q=a+b-c;da,db,dc=abs(q-a),abs(q-b),abs(q-c)
        return a if da<=db and da<=dc else b if db<=dc else c
    for y in range(height):
        mode=source[p];p+=1;row=bytearray(source[p:p+stride]);p+=stride
        for x in range(stride):
            a=row[x-channels] if x>=channels else 0;b=previous[x];c=previous[x-channels] if x>=channels else 0
            predict=[0,a,b,(a+b)//2,paeth(a,b,c)][mode];row[x]=(row[x]+predict)&255
        for x in range(width):
            r,g,b=row[x*channels:x*channels+3];output+=struct.pack('<I',(r<<16)|(g<<8)|b)
        previous=row
    return width,height,output
