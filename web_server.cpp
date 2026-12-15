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
    for(unsigned char c:s){switch(c){case '"':o+="\\\"";break;case '\\':o+="\\\\";break;case '\n':o+="\\n";break;case '\r':o+="\\r";break;case '\t':o+="\\t";break;default:if(c>=32)o+=char(c);}}
    return o;
}
std::string dec(const std::string& s) {
    std::string o;
    for(size_t i=0;i<s.size();++i){
        if(s[i]=='+')o+=' ';
        else if(s[i]=='%'&&i+2<s.size()){try{o+=char(std::stoi(s.substr(i+1,2),nullptr,16));i+=2;}catch(...){o+=s[i];}}
        else o+=s[i];
    } return o;
}
std::map<std::string,std::string> parseForm(const std::string& body) {
    std::map<std::string,std::string> m; std::stringstream ss(body); std::string p;
    while(std::getline(ss,p,'&')){auto n=p.find('=');if(n!=std::string::npos)m[dec(p.substr(0,n))]=dec(p.substr(n+1));}
    return m;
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
void saveQuestions(){
    std::ofstream f(dataDir+"/questions.db",std::ios::trunc);
    for(const auto&q:questions){
        f<<q.id<<"|"<<hexEncode(q.text)<<"|";
        for(size_t i=0;i<q.options.size();++i){if(i)f<<",";f<<hexEncode(q.options[i]);}
        f<<"|"<<q.answer<<"|"<<(q.teacher?"teacher":"general")<<"|"<<hexEncode(q.type)<<"|"<<hexEncode(q.correctText)<<"\n";
    }
}
void loadQuestions(){
    std::ifstream f(dataDir+"/questions.db");std::string line;
    while(std::getline(f,line)){
        std::stringstream ss(line);std::string id,t,opts,a,source,typeEncoded,correctEncoded;
        if(!std::getline(ss,id,'|')||!std::getline(ss,t,'|')||!std::getline(ss,opts,'|')||!std::getline(ss,a,'|'))continue;
        std::getline(ss,source,'|');std::getline(ss,typeEncoded,'|');std::getline(ss,correctEncoded);
        try{
            Question q; q.id=std::stoi(id);q.text=hexDecode(t);q.answer=std::stoi(a);
            q.teacher=(source=="teacher");
            q.type=typeEncoded.empty()?"mcq":hexDecode(typeEncoded);
            q.correctText=hexDecode(correctEncoded);
            if(source.empty()){
                q.teacher=true;
                std::vector<std::string> generalTexts={
                    "Which language is used for this application's backend?",
                    "Which HTML element is commonly used for the main heading?",
                    "Which CSS property changes text colour?",
                    "What does HTTP stand for?"
                };
                if(std::find(generalTexts.begin(),generalTexts.end(),q.text)!=generalTexts.end())q.teacher=false;
            }
            std::stringstream os(opts);std::string x;while(std::getline(os,x,','))q.options.push_back(hexDecode(x));
            if(q.options.size()==4){questions.push_back(q);nextQuestionId=std::max(nextQuestionId,q.id+1);}
        }catch(...){}
    }
    if(questions.empty()){
        questions.push_back({nextQuestionId++,"Which language is used for this application's backend?",{"HTML","C++","CSS","SQL"},1,false,"mcq",""});
        questions.push_back({nextQuestionId++,"Which HTML element is commonly used for the main heading?",{"<p>","<div>","<h1>","<img>"},2,false,"mcq",""});
        questions.push_back({nextQuestionId++,"Which CSS property changes text colour?",{"font-size","color","padding","display"},1,false,"mcq",""});
        questions.push_back({nextQuestionId++,"What does HTTP stand for?",{"HyperText Transfer Protocol","HighText Transfer Program","Home Tool Transfer Protocol","Hyperlink Text Processing"},0,false,"mcq",""});
        saveQuestions();
    }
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
    std::string st=status==200?"200 OK":status==201?"201 Created":status==400?"400 Bad Request":status==403?"403 Forbidden":status==404?"404 Not Found":"500 Internal Server Error";
    std::ostringstream h;h<<"HTTP/1.1 "<<st<<"\r\nContent-Type: "<<type<<"\r\nContent-Length: "<<body.size()<<"\r\nConnection: close\r\nCache-Control: no-store\r\nAccess-Control-Allow-Origin: *\r\nAccess-Control-Allow-Headers: Content-Type\r\nAccess-Control-Allow-Methods: GET,POST,OPTIONS\r\n\r\n";
    std::string out=h.str()+body;size_t sent=0;while(sent<out.size()){int n=send(c,out.data()+sent,(int)(out.size()-sent),0);if(n<=0)break;sent+=n;}
}
std::string mime(const std::string&p){
    auto x=p.find_last_of('.');std::string e=x==std::string::npos?"":p.substr(x);
    if(e==".html")return"text/html; charset=utf-8";if(e==".css")return"text/css; charset=utf-8";
    if(e==".js")return"application/javascript; charset=utf-8";if(e==".svg")return"image/svg+xml";return"application/octet-stream";
}
void handle(SOCKET c){
    std::string raw;char b[8192];size_t end=std::string::npos,contentLen=0;
    while(true){
        int n=recv(c,b,sizeof(b),0);if(n<=0)break;raw.append(b,n);
        end=raw.find("\r\n\r\n");
        if(end!=std::string::npos){
            auto p=raw.find("Content-Length:");
            if(p!=std::string::npos&&p<end){p+=15;while(p<raw.size()&&raw[p]==' ')++p;try{contentLen=std::stoul(raw.substr(p,raw.find("\r\n",p)-p));}catch(...){}}
            if(raw.size()>=end+4+contentLen)break;
        }
        if(raw.size()>4*1024*1024)break;
    }
    if(end==std::string::npos){reply(c,400,"text/plain","Malformed HTTP request");closesocket(c);return;}
    std::stringstream hs(raw.substr(0,end));std::string method,path,ver;hs>>method>>path>>ver;
    std::string body=raw.substr(end+4,contentLen);
    auto qm=path.find('?');if(qm!=std::string::npos)path=path.substr(0,qm);
    auto form=parseForm(body);

    if(method=="OPTIONS")reply(c,200,"application/json","{}");
    else if(method=="GET"&&path=="/api/health")reply(c,200,"application/json","{\"ok\":true,\"server\":\"QuickQuiz C++\"}");
    else if(method=="GET"&&path=="/api/questions")reply(c,200,"application/json",allQuestionsJson(false));
    else if(method=="POST"&&path=="/api/questions"){
        if(field(form,"password")!="1234")reply(c,403,"application/json","{\"ok\":false,\"message\":\"Teacher password is incorrect.\"}");
        else{
            Question q;q.id=nextQuestionId++;q.text=field(form,"question");
            q.teacher=true;
            q.type=field(form,"type");if(q.type.empty())q.type="mcq";
            q.correctText=field(form,"correctText");
            q.options={field(form,"option1"),field(form,"option2"),field(form,"option3"),field(form,"option4")};
            try{q.answer=std::stoi(field(form,"answer"))-1;}catch(...){q.answer=-1;}
            bool ok=!q.text.empty();
            if(q.type=="mcq"){ok=ok&&q.answer>=0&&q.answer<4;for(const auto&o:q.options)if(o.empty())ok=false;}
            else if(q.type=="fill"){ok=ok&&!q.correctText.empty();}
            else if(q.type!="short"&&q.type!="broad"){ok=false;}
            if(!ok){--nextQuestionId;reply(c,400,"application/json","{\"ok\":false,\"message\":\"Complete the question and all required fields for this question type.\"}");}
            else{questions.push_back(q);saveQuestions();reply(c,201,"application/json","{\"ok\":true,\"message\":\"Question added successfully.\"}");}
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
        if(field(form,"password")!="1234")reply(c,403,"application/json","{\"ok\":false,\"message\":\"Teacher password is incorrect.\"}");
        else if(questions.empty())reply(c,400,"application/json","{\"ok\":false,\"message\":\"Add questions before creating an exam.\"}");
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
    std::filesystem::create_directories(dataDir);
    loadQuestions();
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
