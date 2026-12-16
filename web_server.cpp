#include <sys/types.h>
#include <sys/socket.h>
#include <netinet/in.h>
#include <arpa/inet.h>
#include <unistd.h>
#include <netdb.h>
#include <cerrno>
#include <cstdlib>
#include <filesystem>
#include <cstring>
using SOCKET = int;
#define INVALID_SOCKET (-1)
#define SOCKET_ERROR (-1)
#define closesocket close
#include <algorithm>
#include <cctype>
#include <ctime>
#include <fstream>
#include <iostream>
#include <map>
#include <random>
#include <sstream>
#include <string>
#include <vector>
#include <thread>


struct Question { int id; std::string text; std::vector<std::string> options; int answer; bool teacher=false; std::string type="mcq"; std::string correctText; };
struct Submission { std::string name; int score=0; int total=0; std::string answers; };
struct Room { std::string code,title; int duration=15; std::vector<int> questionIds; std::vector<Submission> submissions; };

static std::string appDir;
static std::string publicDir;
static std::string dataDir;
static std::vector<Question> questions;
static std::map<std::string,Room> rooms;
static int nextQuestionId=1;

std::string hexEncode(const std::string& s) {
    const char* h="0123456789ABCDEF"; std::string o;
    for(unsigned char c:s){o+=h[c>>4];o+=h[c&15];} return o;
}
std::string hexDecode(const std::string& s) {
    auto v=[](char c){if(c>='0'&&c<='9')return c-'0';if(c>='A'&&c<='F')return c-'A'+10;if(c>='a'&&c<='f')return c-'a'+10;return 0;};
    std::string o; for(size_t i=0;i+1<s.size();i+=2)o+=char((v(s[i])<<4)|v(s[i+1])); return o;
}
std::string enc(const std::string& s) {
    std::string o;
    const char* hex="0123456789abcdef";
    for(unsigned char c:s){
        switch(c){
            case '"':o+="\\\"";break;
            case '\\':o+="\\\\";break;
            case '\b':o+="\\b";break;
            case '\f':o+="\\f";break;
            case '\n':o+="\\n";break;
            case '\r':o+="\\r";break;
            case '\t':o+="\\t";break;
            default:
                if(c<32){o+="\\u00";o+=hex[c>>4];o+=hex[c&15];}
                else o+=char(c);
        }
    }
    return o;
}
std::string dec(const std::string& s) {
    std::string o;
    auto hexValue=[](char c)->int{
        if(c>='0'&&c<='9')return c-'0';
        if(c>='A'&&c<='F')return c-'A'+10;
        if(c>='a'&&c<='f')return c-'a'+10;
        return -1;
    };
    for(size_t i=0;i<s.size();++i){
        if(s[i]=='+')o+=' ';
        else if(s[i]=='%'){
            if(i+2>=s.size()||hexValue(s[i+1])<0||hexValue(s[i+2])<0)return "";
            o+=char((hexValue(s[i+1])<<4)|hexValue(s[i+2]));
            i+=2;
        }else o+=s[i];
    } return o;
}
bool parseForm(const std::string& body,std::map<std::string,std::string>& fields,std::string& error) {
    std::stringstream ss(body);std::string pair;
    while(std::getline(ss,pair,'&')){
        if(pair.empty())continue;
        auto equals=pair.find('=');
        if(equals==std::string::npos){error="Malformed form data.";return false;}
        const auto encodedKey=pair.substr(0,equals),encodedValue=pair.substr(equals+1);
        auto validEncoding=[](const std::string& value){
            auto hexValue=[](char c){return(c>='0'&&c<='9')||(c>='A'&&c<='F')||(c>='a'&&c<='f');};
            for(size_t i=0;i<value.size();++i)if(value[i]=='%'){
                if(i+2>=value.size()||!hexValue(value[i+1])||!hexValue(value[i+2]))return false;
                i+=2;
            }
            return true;
        };
        if(!validEncoding(encodedKey)||!validEncoding(encodedValue)){error="Malformed percent-encoding in form data.";return false;}
        fields[dec(encodedKey)]=dec(encodedValue);
    }
    return true;
}
std::string field(const std::map<std::string,std::string>& m,const std::string& k){auto i=m.find(k);return i==m.end()?"":i->second;}
std::string questionJson(const Question& q,bool includeAnswer=false) {
    std::string s="{\"id\":"+std::to_string(q.id)+",\"question\":\""+enc(q.text)+"\",\"type\":\""+enc(q.type)+"\",\"options\":[";
    for(size_t i=0;i<q.options.size();++i){if(i)s+=",";s+="\""+enc(q.options[i])+"\"";}
    s+="]";
    if(includeAnswer)s+=",\"answer\":"+std::to_string(q.answer);
    return s+"}";
}
std::string allQuestionsJson(bool includeAnswer=false) {
    std::string s="{\"ok\":true,\"questions\":[";
    for(size_t i=0;i<questions.size();++i){if(i)s+=",";s+=questionJson(questions[i],includeAnswer);}
    return s+"]}";
}
class QuestionsJsonReader {
    const std::string& input;
    size_t pos=0;
    std::string error;

    void whitespace(){while(pos<input.size()&&std::isspace(static_cast<unsigned char>(input[pos])))++pos;}
    bool fail(const std::string& message){error=message+" at byte "+std::to_string(pos);return false;}
    bool take(char expected){
        whitespace();
        if(pos>=input.size()||input[pos]!=expected)return fail(std::string("Expected '")+expected+"'");
        ++pos;return true;
    }
    bool appendCodepoint(std::string& value,unsigned int cp){
        if(cp<=0x7f)value+=char(cp);
        else if(cp<=0x7ff){value+=char(0xc0|(cp>>6));value+=char(0x80|(cp&0x3f));}
        else if(cp<=0xffff){value+=char(0xe0|(cp>>12));value+=char(0x80|((cp>>6)&0x3f));value+=char(0x80|(cp&0x3f));}
        else if(cp<=0x10ffff){value+=char(0xf0|(cp>>18));value+=char(0x80|((cp>>12)&0x3f));value+=char(0x80|((cp>>6)&0x3f));value+=char(0x80|(cp&0x3f));}
        else return fail("Invalid Unicode code point");
        return true;
    }
    bool hex4(unsigned int& value){
        if(input.size()-pos<4)return fail("Incomplete Unicode escape");
        value=0;
        for(int i=0;i<4;++i){
            char c=input[pos++];int digit;
            if(c>='0'&&c<='9')digit=c-'0';
            else if(c>='a'&&c<='f')digit=c-'a'+10;
            else if(c>='A'&&c<='F')digit=c-'A'+10;
            else return fail("Invalid Unicode escape");
            value=(value<<4)|static_cast<unsigned int>(digit);
        }
        return true;
    }
    bool stringValue(std::string& value){
        whitespace();
        if(pos>=input.size()||input[pos++]!='"')return fail("Expected a JSON string");
        value.clear();
        while(pos<input.size()){
            unsigned char c=static_cast<unsigned char>(input[pos++]);
            if(c=='"')return true;
            if(c<0x20)return fail("Unescaped control character in JSON string");
            if(c!='\\'){value+=char(c);continue;}
            if(pos>=input.size())return fail("Incomplete escape sequence");
            char escaped=input[pos++];
            switch(escaped){
                case '"':value+='"';break;
                case '\\':value+='\\';break;
                case '/':value+='/';break;
                case 'b':value+='\b';break;
                case 'f':value+='\f';break;
                case 'n':value+='\n';break;
                case 'r':value+='\r';break;
                case 't':value+='\t';break;
                case 'u':{
                    unsigned int cp;
                    if(!hex4(cp))return false;
                    if(cp>=0xd800&&cp<=0xdbff){
                        if(input.size()-pos<2||input[pos]!='\\'||input[pos+1]!='u')return fail("Missing low surrogate");
                        pos+=2;unsigned int low;
                        if(!hex4(low))return false;
                        if(low<0xdc00||low>0xdfff)return fail("Invalid low surrogate");
                        cp=0x10000+((cp-0xd800)<<10)+(low-0xdc00);
                    }else if(cp>=0xdc00&&cp<=0xdfff)return fail("Unexpected low surrogate");
                    if(!appendCodepoint(value,cp))return false;
                    break;
                }
                default:return fail("Invalid JSON escape");
            }
        }
        return fail("Unterminated JSON string");
    }
    bool integerValue(int& value){
        whitespace();size_t start=pos;
        if(pos<input.size()&&input[pos]=='-')++pos;
        size_t digits=pos;
        while(pos<input.size()&&input[pos]>='0'&&input[pos]<='9')++pos;
        if(pos==digits)return fail("Expected a JSON integer");
        try{
            size_t used=0;long long parsed=std::stoll(input.substr(start,pos-start),&used);
            if(used!=pos-start||parsed<std::numeric_limits<int>::min()||parsed>std::numeric_limits<int>::max())return fail("JSON integer is out of range");
            value=static_cast<int>(parsed);return true;
        }catch(const std::exception&){return fail("Invalid JSON integer");}
    }
    bool boolValue(bool& value){
        whitespace();
        if(input.compare(pos,4,"true")==0){pos+=4;value=true;return true;}
        if(input.compare(pos,5,"false")==0){pos+=5;value=false;return true;}
        return fail("Expected a JSON boolean");
    }
    bool skipValue(){
        whitespace();
        if(pos>=input.size())return fail("Expected a JSON value");
        if(input[pos]=='"'){std::string ignored;return stringValue(ignored);}
        if(input[pos]=='{'){
            ++pos;whitespace();if(pos<input.size()&&input[pos]=='}'){++pos;return true;}
            while(true){
                std::string key;if(!stringValue(key)||!take(':')||!skipValue())return false;
                whitespace();if(pos<input.size()&&input[pos]=='}'){++pos;return true;}
                if(!take(','))return false;
            }
        }
        if(input[pos]=='['){
            ++pos;whitespace();if(pos<input.size()&&input[pos]==']'){++pos;return true;}
            while(true){
                if(!skipValue())return false;
                whitespace();if(pos<input.size()&&input[pos]==']'){++pos;return true;}
                if(!take(','))return false;
            }
        }
        size_t start=pos;
        while(pos<input.size()&&input[pos]!=','&&input[pos]!=']'&&input[pos]!='}'&&!std::isspace(static_cast<unsigned char>(input[pos])))++pos;
        if(start==pos)return fail("Invalid JSON value");
        return true;
    }
    bool stringArray(std::vector<std::string>& values){
        if(!take('['))return false;
        whitespace();if(pos<input.size()&&input[pos]==']'){++pos;return true;}
        while(true){
            std::string value;if(!stringValue(value))return false;
            values.push_back(value);
            whitespace();if(pos<input.size()&&input[pos]==']'){++pos;return true;}
            if(!take(','))return false;
        }
    }
    bool questionObject(Question& question){
        if(!take('{'))return false;
        bool haveId=false,haveText=false,haveOptions=false,haveAnswer=false,haveTeacher=false,haveType=false,haveCorrectText=false;
        whitespace();if(pos<input.size()&&input[pos]=='}')return fail("Question object is empty");
        while(true){
            std::string key;if(!stringValue(key)||!take(':'))return false;
            if(key=="id"){if(!integerValue(question.id))return false;haveId=true;}
            else if(key=="question"){if(!stringValue(question.text))return false;haveText=true;}
            else if(key=="options"){if(!stringArray(question.options))return false;haveOptions=true;}
            else if(key=="answer"){if(!integerValue(question.answer))return false;haveAnswer=true;}
            else if(key=="teacher"){if(!boolValue(question.teacher))return false;haveTeacher=true;}
            else if(key=="type"){if(!stringValue(question.type))return false;haveType=true;}
            else if(key=="correctText"){if(!stringValue(question.correctText))return false;haveCorrectText=true;}
            else if(!skipValue())return false;
            whitespace();if(pos<input.size()&&input[pos]=='}'){++pos;break;}
            if(!take(','))return false;
        }
        if(!haveId||!haveText||!haveOptions||!haveAnswer||!haveTeacher||!haveType||!haveCorrectText)
            return fail("Question object is missing required fields");
        if(question.id<1||question.text.empty())return fail("Question has an invalid ID or empty text");
        if(question.type!="mcq"&&question.type!="fill"&&question.type!="short"&&question.type!="broad")
            return fail("Question has an unsupported type");
        if(question.type=="mcq"&&(question.options.size()!=4||question.answer<0||question.answer>=4))
            return fail("Multiple-choice question has invalid options or answer");
        if(question.type!="mcq"&&!question.options.empty())return fail("Non-MCQ question has options");
        if(question.type=="fill"&&question.correctText.empty())return fail("Fill-in question has no correct answer");
        return true;
    }
public:
    explicit QuestionsJsonReader(const std::string& source):input(source){}
    bool parse(std::vector<Question>& result,std::string& message){
        if(!take('[')){message=error;return false;}
        whitespace();
        if(pos<input.size()&&input[pos]==']')++pos;
        else{
            while(true){
                Question question{};question.answer=-1;
                if(!questionObject(question)){message=error;return false;}
                result.push_back(std::move(question));
                whitespace();if(pos<input.size()&&input[pos]==']'){++pos;break;}
                if(!take(',')){message=error;return false;}
            }
        }
        whitespace();
        if(pos!=input.size()){message="Unexpected data after JSON question array at byte "+std::to_string(pos);return false;}
        return true;
    }
};
bool saveQuestions(std::string& error){
    const std::filesystem::path target=std::filesystem::path(dataDir)/"questions.json";
    const std::filesystem::path temporary=target.string()+".tmp";
    std::ofstream file(temporary,std::ios::binary|std::ios::trunc);
    if(!file){error="Cannot open "+temporary.string()+" for writing.";return false;}
    file<<"[\n";
    for(size_t i=0;i<questions.size();++i){
        const auto& q=questions[i];
        file<<"  {\"id\":"<<q.id<<",\"question\":\""<<enc(q.text)<<"\",\"options\":[";
        for(size_t j=0;j<q.options.size();++j){if(j)file<<",";file<<"\""<<enc(q.options[j])<<"\"";}
        file<<"],\"answer\":"<<q.answer<<",\"teacher\":"<<(q.teacher?"true":"false")
            <<",\"type\":\""<<enc(q.type)<<"\",\"correctText\":\""<<enc(q.correctText)<<"\"}";
        if(i+1<questions.size())file<<",";
        file<<"\n";
    }
    file<<"]\n";
    file.flush();
    if(!file){error="Failed while writing "+temporary.string()+".";file.close();std::error_code ignored;std::filesystem::remove(temporary,ignored);return false;}
    file.close();
    if(file.fail()){error="Failed while closing "+temporary.string()+".";std::error_code ignored;std::filesystem::remove(temporary,ignored);return false;}
    std::error_code ec;
    std::filesystem::rename(temporary,target,ec);
    if(ec){error="Cannot replace "+target.string()+": "+ec.message();std::error_code ignored;std::filesystem::remove(temporary,ignored);return false;}
    return true;
}
bool loadQuestions(std::string& error){
    const std::filesystem::path jsonPath=std::filesystem::path(dataDir)/"questions.json";
    std::error_code existsError;
    const bool jsonExists=std::filesystem::exists(jsonPath,existsError);
    if(existsError){error="Cannot access "+jsonPath.string()+": "+existsError.message();return false;}
    if(jsonExists){
        std::ifstream file(jsonPath,std::ios::binary);
        if(!file){error="Cannot open "+jsonPath.string()+" for reading.";return false;}
        std::ostringstream content;content<<file.rdbuf();
        if(file.bad()){error="Failed while reading "+jsonPath.string()+".";return false;}
        std::vector<Question> loaded;
        const std::string json=content.str();
        QuestionsJsonReader reader(json);
        std::string parseError;
        if(!reader.parse(loaded,parseError)){error="Invalid question JSON in "+jsonPath.string()+": "+parseError;return false;}
        questions=std::move(loaded);
        for(const auto& q:questions)nextQuestionId=std::max(nextQuestionId,q.id+1);
        return true;
    }

    const std::filesystem::path legacyPath=std::filesystem::path(dataDir)/"questions.db";
    existsError.clear();
    const bool legacyExists=std::filesystem::exists(legacyPath,existsError);
    if(existsError){error="Cannot access "+legacyPath.string()+": "+existsError.message();return false;}
    if(legacyExists){
        std::ifstream file(legacyPath);
        if(!file){error="Cannot open legacy question file "+legacyPath.string()+".";return false;}
        std::string line;
        while(std::getline(file,line)){
            std::stringstream ss(line);std::string id,t,opts,a,source,typeEncoded,correctEncoded;
            if(!std::getline(ss,id,'|')||!std::getline(ss,t,'|')||!std::getline(ss,opts,'|')||!std::getline(ss,a,'|'))continue;
            std::getline(ss,source,'|');std::getline(ss,typeEncoded,'|');std::getline(ss,correctEncoded);
            try{
                Question q{};q.id=std::stoi(id);q.text=hexDecode(t);q.answer=std::stoi(a);
                q.teacher=(source=="teacher");
                q.type=typeEncoded.empty()?"mcq":hexDecode(typeEncoded);
                q.correctText=hexDecode(correctEncoded);
                if(source.empty()){
                    q.teacher=true;
                    const std::vector<std::string> generalTexts={
                        "Which language is used for this application's backend?",
                        "Which HTML element is commonly used for the main heading?",
                        "Which CSS property changes text colour?",
                        "What does HTTP stand for?"
                    };
                    if(std::find(generalTexts.begin(),generalTexts.end(),q.text)!=generalTexts.end())q.teacher=false;
                }
                if(q.type=="mcq"){
                    std::stringstream options(opts);std::string option;
                    while(std::getline(options,option,','))q.options.push_back(hexDecode(option));
                }
                const bool validType=q.type=="mcq"||q.type=="fill"||q.type=="short"||q.type=="broad";
                if(q.id>0&&!q.text.empty()&&validType&&(q.type!="mcq"||q.options.size()==4)){
                    questions.push_back(std::move(q));
                    nextQuestionId=std::max(nextQuestionId,questions.back().id+1);
                }
            }catch(const std::exception&){}
        }
        if(file.bad()){error="Failed while reading legacy question file "+legacyPath.string()+".";return false;}
    }
    if(questions.empty()){
        questions.push_back({nextQuestionId++,"Which language is used for this application's backend?",{"HTML","C++","CSS","SQL"},1,false,"mcq",""});
        questions.push_back({nextQuestionId++,"Which HTML element is commonly used for the main heading?",{"<p>","<div>","<h1>","<img>"},2,false,"mcq",""});
        questions.push_back({nextQuestionId++,"Which CSS property changes text colour?",{"font-size","color","padding","display"},1,false,"mcq",""});
        questions.push_back({nextQuestionId++,"What does HTTP stand for?",{"HyperText Transfer Protocol","HighText Transfer Program","Home Tool Transfer Protocol","Hyperlink Text Processing"},0,false,"mcq",""});
    }
    return saveQuestions(error);
}
Question* findQuestion(int id){for(auto& q:questions)if(q.id==id)return &q;return nullptr;}
std::string roomCode(){
    static const char* chars="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    std::mt19937 rng((unsigned)std::time(nullptr)+(unsigned)rooms.size()*971u);
    std::string c;do{c.clear();for(int i=0;i<6;++i)c+=chars[rng()%(std::char_traits<char>::length(chars))];}while(rooms.count(c));return c;
}
std::string roomQuestionsJson(const Room& r){
    std::string s="{\"ok\":true,\"code\":\""+r.code+"\",\"title\":\""+enc(r.title)+"\",\"duration\":"+std::to_string(r.duration)+",\"questions\":[";
    bool first=true;for(int id:r.questionIds){auto*q=findQuestion(id);if(!q)continue;if(!first)s+=",";first=false;s+=questionJson(*q,false);}
    return s+"]}";
}
std::string resultsJson(const Room&r){
    std::string s="{\"ok\":true,\"code\":\""+r.code+"\",\"title\":\""+enc(r.title)+"\",\"results\":[";
    for(size_t i=0;i<r.submissions.size();++i){if(i)s+=",";const auto&x=r.submissions[i];s+="{\"name\":\""+enc(x.name)+"\",\"score\":"+std::to_string(x.score)+",\"total\":"+std::to_string(x.total)+",\"answers\":\""+enc(x.answers)+"\"}";}
    return s+"]}";
}
void reply(SOCKET c,int status,const std::string&type,const std::string&body){
    std::string st=status==200?"200 OK":status==201?"201 Created":status==400?"400 Bad Request":status==403?"403 Forbidden":status==404?"404 Not Found":status==413?"413 Payload Too Large":"500 Internal Server Error";
    std::ostringstream h;h<<"HTTP/1.1 "<<st<<"\r\nContent-Type: "<<type<<"\r\nContent-Length: "<<body.size()<<"\r\nConnection: close\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Methods: GET,POST,OPTIONS\r\n\r\n";
    std::string out=h.str()+body;size_t sent=0;while(sent<out.size()){int n=send(c,out.data()+sent,(int)(out.size()-sent),0);if(n<=0)break;sent+=n;}
}
std::string lowerAscii(std::string value){
    std::transform(value.begin(),value.end(),value.begin(),[](unsigned char c){return static_cast<char>(std::tolower(c));});
    return value;
}
std::string trimAscii(const std::string& value){
    size_t first=0,last=value.size();
    while(first<last&&std::isspace(static_cast<unsigned char>(value[first])))++first;
    while(last>first&&std::isspace(static_cast<unsigned char>(value[last-1])))--last;
    return value.substr(first,last-first);
}
bool decodeChunked(const std::string& encoded,std::string& decoded,bool& complete,std::string& error){
    size_t pos=0;decoded.clear();complete=false;
    while(true){
        const size_t lineEnd=encoded.find("\r\n",pos);
        if(lineEnd==std::string::npos)return true;
        std::string sizeText=encoded.substr(pos,lineEnd-pos);
        const auto extension=sizeText.find(';');
        if(extension!=std::string::npos)sizeText.resize(extension);
        sizeText=trimAscii(sizeText);
        if(sizeText.empty()){error="Malformed chunked request body.";return false;}
        size_t chunkSize=0;
        try{
            size_t used=0;chunkSize=std::stoull(sizeText,&used,16);
            if(used!=sizeText.size()){error="Malformed chunk size.";return false;}
        }catch(const std::exception&){error="Malformed chunk size.";return false;}
        pos=lineEnd+2;
        if(chunkSize==0){
            while(true){
                const size_t trailerEnd=encoded.find("\r\n",pos);
                if(trailerEnd==std::string::npos)return true;
                if(trailerEnd==pos){complete=true;return true;}
                pos=trailerEnd+2;
            }
        }
        if(chunkSize>4*1024*1024||decoded.size()>4*1024*1024-chunkSize){
            error="Request body exceeds the 4 MB limit.";return false;
        }
        if(encoded.size()-pos<chunkSize+2)return true;
        decoded.append(encoded,pos,chunkSize);
        pos+=chunkSize;
        if(encoded.compare(pos,2,"\r\n")!=0){error="Malformed chunk terminator.";return false;}
        pos+=2;
    }
}
std::string mime(const std::string&p){
    auto x=p.find_last_of('.');std::string e=x==std::string::npos?"":p.substr(x);
    if(e==".html")return"text/html; charset=utf-8";if(e==".css")return"text/css; charset=utf-8";
    if(e==".js")return"application/javascript; charset=utf-8";if(e==".svg")return"image/svg+xml";return"application/octet-stream";
}
void handle(SOCKET c){
    std::string raw,body,requestError;char b[8192];size_t end=std::string::npos,contentLen=0;
    bool headersParsed=false,hasContentLength=false,chunked=false,bodyReady=false;
    while(true){
        int n=recv(c,b,sizeof(b),0);if(n<=0)break;raw.append(b,n);
        if(raw.size()>4*1024*1024+64*1024){requestError="Request exceeds the 4 MB body limit.";break;}
        end=raw.find("\r\n\r\n");
        if(end!=std::string::npos&&!headersParsed){
            headersParsed=true;
            std::stringstream headers(raw.substr(0,end));std::string line;
            std::getline(headers,line);
            while(std::getline(headers,line)){
                if(!line.empty()&&line.back()=='\r')line.pop_back();
                const auto colon=line.find(':');if(colon==std::string::npos)continue;
                const std::string name=lowerAscii(trimAscii(line.substr(0,colon)));
                const std::string value=trimAscii(line.substr(colon+1));
                if(name=="content-length"){
                    try{
                        size_t used=0;unsigned long long parsed=std::stoull(value,&used);
                        if(used!=value.size()||parsed>4*1024*1024){requestError="Invalid or oversized Content-Length.";break;}
                        contentLen=static_cast<size_t>(parsed);hasContentLength=true;
                    }catch(const std::exception&){requestError="Invalid Content-Length.";break;}
                }else if(name=="transfer-encoding"&&lowerAscii(value).find("chunked")!=std::string::npos)chunked=true;
            }
        }
        if(!requestError.empty())break;
        if(headersParsed&&end!=std::string::npos){
            const size_t bodyStart=end+4;
            if(chunked){
                if(!decodeChunked(raw.substr(bodyStart),body,bodyReady,requestError))break;
                if(bodyReady)break;
            }else{
                const size_t expected=hasContentLength?contentLen:0;
                if(raw.size()>=bodyStart+expected){body=raw.substr(bodyStart,expected);bodyReady=true;break;}
            }
        }
    }
    if(!requestError.empty()){
        const int status=requestError.find("exceeds")!=std::string::npos||requestError.find("oversized")!=std::string::npos?413:400;
        reply(c,status,"application/json","{\"ok\":false,\"message\":\""+enc(requestError)+"\"}");closesocket(c);return;
    }
    if(end==std::string::npos||!bodyReady){reply(c,400,"application/json","{\"ok\":false,\"message\":\"Malformed or incomplete HTTP request.\"}");closesocket(c);return;}
    std::stringstream hs(raw.substr(0,end));std::string method,path,ver;hs>>method>>path>>ver;
    auto qm=path.find('?');if(qm!=std::string::npos)path=path.substr(0,qm);
    std::map<std::string,std::string> form;std::string formError;
    if(!parseForm(body,form,formError)){reply(c,400,"application/json","{\"ok\":false,\"message\":\""+enc(formError)+"\"}");closesocket(c);return;}

    if(method=="OPTIONS")reply(c,200,"application/json","{}");
    else if(method=="GET"&&path=="/api/health")reply(c,200,"application/json","{\"ok\":true,\"server\":\"QuickQuiz C++\"}");
    else if(method=="GET"&&path=="/api/questions")reply(c,200,"application/json",allQuestionsJson(false));
    else if(method=="POST"&&path=="/api/questions"){
        Question q{};q.id=nextQuestionId;q.text=trimAscii(field(form,"question"));q.answer=-1;
        q.teacher=true;
        q.type=field(form,"type");if(q.type.empty())q.type="mcq";
        std::string validationError;
        if(q.text.empty())validationError="Question text is required.";
        else if(q.type!="mcq"&&q.type!="fill"&&q.type!="short"&&q.type!="broad")validationError="Unsupported question type.";
        else if(q.type=="mcq"){
            q.options={trimAscii(field(form,"option1")),trimAscii(field(form,"option2")),trimAscii(field(form,"option3")),trimAscii(field(form,"option4"))};
            for(const auto& option:q.options)if(option.empty()){validationError="All four multiple-choice options are required.";break;}
            const std::string answer=field(form,"answer");
            if(validationError.empty()){
                try{
                    size_t used=0;int selected=std::stoi(answer,&used);
                    if(used!=answer.size()||selected<1||selected>4)validationError="Select a correct option from 1 to 4.";
                    else q.answer=selected-1;
                }catch(const std::exception&){validationError="Select a correct option from 1 to 4.";}
            }
        }else if(q.type=="fill"){
            q.correctText=trimAscii(field(form,"correctText"));
            if(q.correctText.empty())validationError="A correct answer is required for fill-in-the-blank questions.";
        }
        if(!validationError.empty())reply(c,400,"application/json","{\"ok\":false,\"message\":\""+enc(validationError)+"\"}");
        else{
            questions.push_back(q);
            std::string saveError;
            if(!saveQuestions(saveError)){
                questions.pop_back();
                reply(c,500,"application/json","{\"ok\":false,\"message\":\"Question was not saved. "+enc(saveError)+"\"}");
            }else{
                ++nextQuestionId;
                reply(c,201,"application/json","{\"ok\":true,\"message\":\"Question saved successfully.\",\"question\":"+questionJson(q,false)+"}");
            }
        }
    }
    else if(method=="POST"&&path=="/api/submit"){
        int id=-1,choice=-1;try{id=std::stoi(field(form,"id"));choice=field(form,"choice").empty()?(-1):std::stoi(field(form,"choice"));}catch(...){}
        auto*q=findQuestion(id);if(!q)reply(c,404,"application/json","{\"ok\":false,\"message\":\"Question not found.\"}");
        else{
            bool correct=false;
            if(q->type=="mcq")correct=(choice==q->answer);
            else if(q->type=="fill"){
                std::string given=field(form,"answer"),expected=q->correctText;
                transform(given.begin(),given.end(),given.begin(),::tolower);transform(expected.begin(),expected.end(),expected.begin(),::tolower);
                given.erase(given.begin(),std::find_if(given.begin(),given.end(),[](unsigned char ch){return !std::isspace(ch);}));
                given.erase(std::find_if(given.rbegin(),given.rend(),[](unsigned char ch){return !std::isspace(ch);}).base(),given.end());
                expected.erase(expected.begin(),std::find_if(expected.begin(),expected.end(),[](unsigned char ch){return !std::isspace(ch);}));
                expected.erase(std::find_if(expected.rbegin(),expected.rend(),[](unsigned char ch){return !std::isspace(ch);}).base(),expected.end());
                correct=!given.empty()&&given==expected;
            }
            else correct=false;
            reply(c,200,"application/json",std::string("{\"ok\":true,\"correct\":")+(correct?"true":"false")+",\"correctAnswer\":"+std::to_string(q->answer)+",\"message\":\""+(q->type=="short"||q->type=="broad"?"Response submitted for teacher review.":(correct?"Correct!":"Not quite. Keep going!"))+"\"}");
        }
    }
    else if(method=="POST"&&path=="/api/rooms"){
        if(questions.empty())reply(c,400,"application/json","{\"ok\":false,\"message\":\"Add questions before creating an exam.\"}");
        else{
            Room r;r.code=roomCode();r.title=field(form,"title");if(r.title.empty())r.title="Classroom Exam";
            try{r.duration=std::stoi(field(form,"duration"));}catch(...){r.duration=15;}r.duration=std::clamp(r.duration,1,180);
            for(const auto&q:questions)if(q.teacher)r.questionIds.push_back(q.id);
            if(r.questionIds.empty()){reply(c,400,"application/json","{\"ok\":false,\"message\":\"Add at least one teacher question before creating an exam.\"}");}
            else{rooms[r.code]=r;
            reply(c,201,"application/json","{\"ok\":true,\"code\":\""+r.code+"\",\"title\":\""+enc(r.title)+"\",\"duration\":"+std::to_string(r.duration)+"}");
            }
        }
    }
    else if(method=="GET"&&path.rfind("/api/rooms/",0)==0&&path.find("/results")!=std::string::npos){
        std::string code=path.substr(11,path.find("/results")-11);auto it=rooms.find(code);
        if(it==rooms.end())reply(c,404,"application/json","{\"ok\":false,\"message\":\"Room not found.\"}");
        else reply(c,200,"application/json",resultsJson(it->second));
    }
    else if(method=="GET"&&path.rfind("/api/rooms/",0)==0){
        std::string code=path.substr(11);auto it=rooms.find(code);
        if(it==rooms.end())reply(c,404,"application/json","{\"ok\":false,\"message\":\"Room code not found. Ask your teacher to check it.\"}");
        else reply(c,200,"application/json",roomQuestionsJson(it->second));
    }
    else if(method=="POST"&&path.rfind("/api/rooms/",0)==0&&path.size()>11&&path.find("/submit")!=std::string::npos){
        std::string code=path.substr(11,path.find("/submit")-11);auto it=rooms.find(code);
        if(it==rooms.end())reply(c,404,"application/json","{\"ok\":false,\"message\":\"Room not found.\"}");
        else{
            std::string name=field(form,"name");if(name.empty())name="Student";
            std::string packed=field(form,"answers");std::stringstream ss(packed);std::string pair;int score=0,total=0;
            while(std::getline(ss,pair,';')){
                auto p=pair.find(':');if(p==std::string::npos)continue;
                try{
                    int id=std::stoi(pair.substr(0,p));std::string value=pair.substr(p+1);
                    auto*q=findQuestion(id);
                    if(q&&std::find(it->second.questionIds.begin(),it->second.questionIds.end(),id)!=it->second.questionIds.end()){
                        if(q->type=="mcq"){
                            int choice=std::stoi(value);++total;if(choice==q->answer)++score;
                        }else if(q->type=="fill"){
                            ++total;transform(value.begin(),value.end(),value.begin(),::tolower);transform(q->correctText.begin(),q->correctText.end(),q->correctText.begin(),::tolower);
                            if(!value.empty()&&value==q->correctText)++score;
                        }else if(q->type=="short"||q->type=="broad"){
                            ++total;
                        }
                    }
                }catch(...){}
            }
            it->second.submissions.push_back({name,score,(int)it->second.questionIds.size(),packed});
            reply(c,200,"application/json","{\"ok\":true,\"score\":"+std::to_string(score)+",\"total\":"+std::to_string(it->second.questionIds.size())+"}");
        }
    }
    else if(method=="GET"&&(path=="/main.cpp"||path=="/cpp/main.cpp"||path=="/source/main.cpp")){
        std::ifstream f(appDir+"/main.cpp",std::ios::binary);
        if(!f)reply(c,404,"text/plain","main.cpp not found");
        else{std::ostringstream x;x<<f.rdbuf();reply(c,200,"text/plain; charset=utf-8",x.str());}
    }
    else if(method=="GET"){
        std::string rel=path=="/"?"/index.html":path;
        if(rel.find("..")!=std::string::npos||rel.find('\\')!=std::string::npos)reply(c,403,"text/plain","Forbidden");
        else{
            // Serve index.html for directory URLs such as /teacher/ and /student/.
            if(!rel.empty()&&rel.back()=='/') rel += "index.html";
            else {
                const auto slash=rel.find_last_of('/');
                const auto dot=rel.find_last_of('.');
                if(slash!=std::string::npos && (dot==std::string::npos || dot<slash)) rel += "/index.html";
            }
            std::ifstream f(publicDir+rel,std::ios::binary);
            if(!f)reply(c,404,"text/plain","File not found");
            else{std::ostringstream x;x<<f.rdbuf();reply(c,200,mime(rel),x.str());}
        }
    }else reply(c,404,"application/json","{\"ok\":false,\"message\":\"API route not found.\"}");
    closesocket(c);
}
int main(){
    char cwd[4096];
    if(!getcwd(cwd,sizeof(cwd))){std::cerr<<"Cannot determine working directory\\n";return 1;}
    appDir=cwd;
    const char* dataEnv=std::getenv("DATA_DIR");
    dataDir=dataEnv?dataEnv:(appDir+"/data");
    publicDir=appDir+"/public";
    std::error_code directoryError;
    std::filesystem::create_directories(dataDir,directoryError);
    if(directoryError){std::cerr<<"Cannot create question data directory "<<dataDir<<": "<<directoryError.message()<<"\n";return 1;}
    if(dataDir=="/tmp"||dataDir.rfind("/tmp/",0)==0)
        std::cerr<<"WARNING: question JSON is stored under "<<dataDir<<", which is temporary container storage and is not persistent on Vercel.\n";
    std::string loadError;
    if(!loadQuestions(loadError)){std::cerr<<"Cannot load questions: "<<loadError<<"\n";return 1;}
    const char* portEnv=std::getenv("PORT");
    int port=portEnv?std::atoi(portEnv):8080;
    SOCKET server=socket(AF_INET,SOCK_STREAM,0);
    if(server==INVALID_SOCKET){perror("socket");return 1;}
    int yes=1;setsockopt(server,SOL_SOCKET,SO_REUSEADDR,&yes,sizeof(yes));
    sockaddr_in addr{};addr.sin_family=AF_INET;addr.sin_addr.s_addr=htonl(INADDR_ANY);addr.sin_port=htons((unsigned short)port);
    if(bind(server,(sockaddr*)&addr,sizeof(addr))==SOCKET_ERROR||listen(server,128)==SOCKET_ERROR){perror("bind/listen");close(server);return 1;}
    std::cout<<"QuickQuiz C++ backend listening on port "<<port<<"\\n";
    while(true){SOCKET client=accept(server,nullptr,nullptr);if(client!=INVALID_SOCKET)handle(client);}
    close(server);return 0;
}
