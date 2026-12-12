// SPDX-License-Identifier: AGPL-3.0-only
// Narrow filesystem adapter for the app's existing session/sampling repository.
// Values live in IndexedDB. Async operations and runBrowserTask await durability.
import 'dart:convert';
import 'dart:js_interop';
import 'dart:typed_data';
import 'bridge.dart';

class Platform {
  static const isAndroid = false;
  static const isBrowser = true;
  static const operatingSystem = 'browser';
}
class OSError {
  const OSError([this.message = '', this.errorCode = -1]);
  final String message; final int errorCode;
}
class FileSystemException implements Exception {
  const FileSystemException([this.message = '', this.path = '', this.osError]);
  final String message, path; final OSError? osError;
  @override String toString() => 'FileSystemException: $message ($path)';
}
String _normalize(String value) {
  final parts = <String>[];
  for (final part in value.split('/')) {
    if (part.isEmpty || part == '.') continue;
    if (part == '..') { if (parts.isNotEmpty) parts.removeLast(); }
    else parts.add(part);
  }
  return '/${parts.join('/')}';
}
Map<String,dynamic>? _read(String path) {
  final value = browserHost.files.get(path.toJS)?.toDart;
  return value == null ? null : (jsonDecode(value) as Map).cast<String,dynamic>();
}
void _write(String path, String kind, String text) => browserHost.files.put(path.toJS, jsonEncode({'kind':kind,'text':text,'modified':DateTime.now().millisecondsSinceEpoch}).toJS);
Future<void> _flush() async { await browserHost.invoke('storage'.toJS,'flush'.toJS,null).toDart; }
class FileStat {
  FileStat(this.modified); final DateTime modified;
}
abstract class FileSystemEntity {
  FileSystemEntity(String path): path = _normalize(path);
  final String path;
  Uri get uri => Uri.file(path);
  Directory get parent => Directory(path.substring(0,path.lastIndexOf('/')));
  bool existsSync() => _read(path) != null;
  Future<bool> exists() async => existsSync();
  FileStat statSync() => FileStat(DateTime.fromMillisecondsSinceEpoch((_read(path)?['modified'] as int?) ?? 0));
  Future<FileStat> stat() async => statSync();
}
class Directory extends FileSystemEntity {
  Directory(super.path);
  static Directory get systemTemp => Directory('/mobile-maia/tmp')..createSync(recursive:true);
  Future<Directory> createTemp([String? prefix]) async {
    final directory = Directory('$path/${prefix ?? ''}${DateTime.now().microsecondsSinceEpoch}');
    await directory.create(recursive:true);
    return directory;
  }
  void createSync({bool recursive = false}) {
    if (existsSync()) return;
    if (recursive && path != '/' && parent.path != path) parent.createSync(recursive:true);
    _write(path,'directory','');
  }
  Future<Directory> create({bool recursive = false}) async { createSync(recursive:recursive); await _flush(); return this; }
  List<FileSystemEntity> listSync({bool recursive = false, bool followLinks = true}) {
    if (!existsSync()) return [];
    final prefix = path == '/' ? '/' : '$path/';
    return browserHost.files.keys().toDart.map((x)=>x.toDart)
      .where((key)=>key.startsWith(prefix) && key != path && (recursive || !key.substring(prefix.length).contains('/')))
      .map((key)=>_read(key)?['kind'] == 'directory' ? Directory(key) : File(key)).toList();
  }
  Stream<FileSystemEntity> list({bool recursive = false,bool followLinks = true}) async* { yield* Stream.fromIterable(listSync(recursive:recursive,followLinks:followLinks)); }
  void deleteSync({bool recursive = false}) {
    final entries = listSync(recursive:true);
    if (!recursive && entries.isNotEmpty) throw FileSystemException('Directory not empty',path,const OSError('',39));
    for (final entry in entries) browserHost.files.remove(entry.path.toJS);
    browserHost.files.remove(path.toJS);
  }
  Future<Directory> delete({bool recursive = false}) async { deleteSync(recursive:recursive); await _flush(); return this; }
}
enum FileMode { read, write, append }
class File extends FileSystemEntity {
  File(super.path);
  String readAsStringSync() {
    final value = _read(path);
    if (value == null) throw FileSystemException('No such file',path,const OSError('',2));
    return value['bytesBase64'] != null ? utf8.decode(base64Decode(value['bytesBase64'] as String)) : value['text'] as String;
  }
  Future<String> readAsString() async => readAsStringSync();
  Uint8List readAsBytesSync() {
    final value = _read(path);
    if (value == null) throw FileSystemException('No such file',path,const OSError('',2));
    return value['bytesBase64'] != null ? base64Decode(value['bytesBase64'] as String) : Uint8List.fromList(utf8.encode(value['text'] as String));
  }
  Future<Uint8List> readAsBytes() async => readAsBytesSync();
  int lengthSync() => readAsBytesSync().length;
  Future<int> length() async => lengthSync();
  void writeAsStringSync(String text,{bool flush = false, FileMode mode = FileMode.write}) {
    parent.createSync(recursive:true);
    _write(path,'file',mode == FileMode.append && existsSync() ? readAsStringSync()+text : text);
  }
  Future<File> writeAsString(String text,{bool flush = false, FileMode mode = FileMode.write}) async { writeAsStringSync(text,mode:mode); await _flush(); return this; }
  void writeAsBytesSync(List<int> bytes) {
    parent.createSync(recursive:true);
    browserHost.files.put(path.toJS,jsonEncode({'kind':'file','bytesBase64':base64Encode(bytes),'modified':DateTime.now().millisecondsSinceEpoch}).toJS);
  }
  Future<File> writeAsBytes(List<int> bytes,{bool flush=false}) async { writeAsBytesSync(bytes); await _flush(); return this; }
  File renameSync(String target) {
    final bytes = readAsBytesSync(), destination=File(target);
    destination.writeAsBytesSync(bytes); browserHost.files.remove(path.toJS); return destination;
  }
  Future<File> rename(String target) async { final result=renameSync(target); await _flush(); return result; }
  void deleteSync() { browserHost.files.remove(path.toJS); }
  Future<File> delete() async { deleteSync(); await _flush(); return this; }
  Stream<List<int>> openRead([int? start,int? end]) async* { final bytes=readAsBytesSync(); yield bytes.sublist(start ?? 0,end); }
  BrowserIOSink openWrite() => BrowserIOSink(this);
  RandomAccessFile openSync({FileMode mode=FileMode.read}) {
    if (mode == FileMode.write) writeAsBytesSync([]);
    else if (!existsSync()) {
      if (mode == FileMode.append) writeAsBytesSync([]);
      else throw FileSystemException('No such file',path,const OSError('',2));
    }
    return RandomAccessFile(this,mode == FileMode.append ? lengthSync() : 0);
  }
  Future<RandomAccessFile> open({FileMode mode=FileMode.read}) async => openSync(mode:mode);
}
class RandomAccessFile {
  RandomAccessFile(this.file,this.position); final File file; int position;
  void writeStringSync(String value) => writeFromSync(utf8.encode(value));
  void writeFromSync(List<int> bytes,[int start=0,int? end]) {
    final part=bytes.sublist(start,end), old=file.readAsBytesSync();
    final result=Uint8List(position+part.length > old.length ? position+part.length : old.length)..setAll(0,old)..setAll(position,part);
    file.writeAsBytesSync(result);position+=part.length;
  }
  void writeByteSync(int byte) => writeFromSync([byte]);
  Future<RandomAccessFile> writeString(String value) async {writeStringSync(value);await _flush();return this;}
  Future<RandomAccessFile> writeFrom(List<int> bytes,[int start=0,int? end]) async {writeFromSync(bytes,start,end);await _flush();return this;}
  Future<Uint8List> read(int count) async {
    final all=file.readAsBytesSync(), end=position+count < all.length ? position+count : all.length;
    final result=all.sublist(position,end);position=end;return result;
  }
  void flushSync() {}
  void closeSync() {}
  Future<void> flush() => _flush();
  Future<void> close() => _flush();
}

class BrowserIOSink {
  BrowserIOSink(this.file); final File file; final _buffer=StringBuffer();
  void write(Object? value) => _buffer.write(value);
  Future<void> flush() async { await file.writeAsString(_buffer.toString(),flush:true); }
  Future<void> close() => flush();
}

// Commit all imported/deleted games in one IDB transaction. The mirror changes
// only after commit; an abort leaves both durable games and visible rows intact.
Future<void> browserWriteFiles(Map<String, String?> files) async {
  final modified = DateTime.now().millisecondsSinceEpoch;
  await browserHost.files.batch({for (final entry in files.entries)
    entry.key: entry.value == null ? null : jsonEncode({
      'kind':'file', 'text':entry.value, 'modified':modified,
    })}.jsify()!).toDart;
}
