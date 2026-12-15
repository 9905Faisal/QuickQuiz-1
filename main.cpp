#include <bits/stdc++.h>
using namespace std;

/*
    MINI QUIZ / EXAM APP
    --------------------
    OOP concepts demonstrated:
      1. Encapsulation: Question data is private; access is controlled by methods.
      2. Inheritance: MCQ, TrueFalse and ShortAnswer inherit from Question.
      3. Polymorphism: checkAnswer() is overridden for each question type.
      4. Abstraction: Question is an abstract class because checkAnswer() is pure virtual.

    Portals:
      1. General Quiz Portal
      2. Teacher Question Maker Portal
      3. Live Exam Room Portal

    Note: This is a console-based, single-computer demonstration.
    Questions are kept in memory and reset when the program closes.
    The live-room timer checks whether an answer was submitted before the
    deadline, but standard console input cannot forcibly interrupt a user
    who is still typing an answer.
*/

string readLine(const string& prompt) {
    cout << prompt << flush;
    string value;
    getline(cin, value);
    return value;
}

int readInt(const string& prompt, int low, int high) {
    while (true) {
        cout << prompt << flush;
        string line;
        getline(cin, line);
        stringstream ss(line);
        int value;
        char extra;
        if (ss >> value && !(ss >> extra) && value >= low && value <= high) {
            return value;
        }
        cout << "Please enter a number from " << low << " to " << high << ".\n";
    }
}

string normalize(string s) {
    string result;
    for (unsigned char ch : s) {
        if (!isspace(ch)) result += static_cast<char>(tolower(ch));
    }
    return result;
}

// Abstract base class
class Question {
private:
    string questionText;
    int marks;

public:
    Question(const string& text, int mark) : questionText(text), marks(mark) {}
    virtual ~Question() = default;

    // Encapsulated data is accessed through public methods.
    string getQuestionText() const { return questionText; }
    int getMarks() const { return marks; }

    virtual void display() const = 0;
    virtual bool checkAnswer(const string& answer) const = 0;
    virtual string typeName() const = 0;
};

// Inheritance: MCQ is a child of Question.
class MCQ : public Question {
private:
    vector<string> options;
    int correctOption; // 1-based

public:
    MCQ(const string& text, int mark, const vector<string>& opts, int correct)
        : Question(text, mark), options(opts), correctOption(correct) {}

    void display() const override {
        cout << getQuestionText() << "\n";
        for (size_t i = 0; i < options.size(); ++i) {
            cout << "  " << i + 1 << ". " << options[i] << "\n";
        }
    }

    bool checkAnswer(const string& answer) const override {
        try {
            size_t used = 0;
            int choice = stoi(answer, &used);
            return used == answer.size() && choice == correctOption;
        } catch (...) {
            return false;
        }
    }

    string typeName() const override { return "MCQ"; }
};

// Inheritance: TrueFalse is a child of Question.
class TrueFalse : public Question {
private:
    bool correctAnswer;

public:
    TrueFalse(const string& text, int mark, bool correct)
        : Question(text, mark), correctAnswer(correct) {}

    void display() const override {
        cout << getQuestionText() << "\n";
        cout << "  1. True\n  2. False\n";
    }

    bool checkAnswer(const string& answer) const override {
        string a = normalize(answer);
        bool userAnswer;
        if (a == "1" || a == "true" || a == "t") userAnswer = true;
        else if (a == "2" || a == "false" || a == "f") userAnswer = false;
        else return false;
        return userAnswer == correctAnswer;
    }

    string typeName() const override { return "True/False"; }
};

// Inheritance: ShortAnswer is a child of Question.
class ShortAnswer : public Question {
private:
    string correctAnswer;

public:
    ShortAnswer(const string& text, int mark, const string& correct)
        : Question(text, mark), correctAnswer(correct) {}

    void display() const override {
        cout << getQuestionText() << "\n";
        cout << "(Write a short answer.)\n";
    }

    bool checkAnswer(const string& answer) const override {
        return normalize(answer) == normalize(correctAnswer);
    }

    string typeName() const override { return "Short Answer"; }
};

class QuizApp {
private:
    vector<shared_ptr<Question>> questionBank;
    string teacherPassword = "1234"; // Demo password; change before presenting.

    void addSampleQuestions() {
        questionBank.push_back(make_shared<MCQ>(
            "Which language is commonly used to learn object-oriented programming?",
            1, vector<string>{"HTML", "C++", "CSS", "SQL"}, 2));

        questionBank.push_back(make_shared<TrueFalse>(
            "A class is a blueprint for creating objects.", 1, true));

        questionBank.push_back(make_shared<ShortAnswer>(
            "Which OOP concept allows one class to acquire another class's features?",
            1, "inheritance"));
    }

    void showScore(int score, int total) const {
        cout << "\n----------------------------------\n";
        cout << "Your score: " << score << " / " << total << "\n";
        if (total > 0) {
            cout << "Percentage: " << fixed << setprecision(1)
                 << (100.0 * score / total) << "%\n";
        }
        cout << "----------------------------------\n";
    }

    bool teacherLogin() const {
        cout << "\n--- Teacher Login ---\n";
        string password = readLine("Enter demo password (1234): ");
        if (password == teacherPassword) {
            cout << "Login successful.\n";
            return true;
        }
        cout << "Incorrect password.\n";
        return false;
    }

    void createQuestion() {
        cout << "\n--- Create a Question ---\n";
        cout << "1. MCQ\n2. True/False\n3. Short Answer\n";
        int type = readInt("Choose question type: ", 1, 3);
        string text = readLine("Enter question: ");
        int marks = readInt("Enter marks (1-10): ", 1, 10);

        if (type == 1) {
            vector<string> options;
            cout << "Enter four options:\n";
            for (int i = 0; i < 4; ++i) {
                options.push_back(readLine("Option " + to_string(i + 1) + ": "));
            }
            int correct = readInt("Correct option (1-4): ", 1, 4);
            questionBank.push_back(make_shared<MCQ>(text, marks, options, correct));
        } else if (type == 2) {
            int correct = readInt("Correct answer (1=True, 2=False): ", 1, 2);
            questionBank.push_back(make_shared<TrueFalse>(text, marks, correct == 1));
        } else {
            string correct = readLine("Expected short answer: ");
            questionBank.push_back(make_shared<ShortAnswer>(text, marks, correct));
        }

        cout << "Question added successfully.\n";
    }

    void teacherPortal() {
        if (!teacherLogin()) return;

        while (true) {
            cout << "\n========== TEACHER QUESTION MAKER ==========\n";
            cout << "1. Create a question\n";
            cout << "2. View question bank\n";
            cout << "3. Back to main menu\n";
            int choice = readInt("Choose: ", 1, 3);

            if (choice == 1) createQuestion();
            else if (choice == 2) viewQuestionBank();
            else break;
        }
    }

    void viewQuestionBank() const {
        cout << "\n--- Question Bank ---\n";
        if (questionBank.empty()) {
            cout << "No questions available.\n";
            return;
        }

        for (size_t i = 0; i < questionBank.size(); ++i) {
            cout << "\nQ" << i + 1 << " [" << questionBank[i]->typeName()
                 << ", " << questionBank[i]->getMarks() << " mark(s)]\n";
            questionBank[i]->display();
        }
    }

    vector<shared_ptr<Question>> selectQuestions() const {
        vector<shared_ptr<Question>> selected;
        if (questionBank.empty()) return selected;

        cout << "\nAvailable questions: " << questionBank.size() << "\n";
        int count = readInt("How many questions should be included? (1-" +
                            to_string(questionBank.size()) + "): ",
                            1, static_cast<int>(questionBank.size()));

        cout << "Enter the question numbers separated by spaces (example: 1 2 3):\n";
        while (true) {
            string line = readLine("> ");
            stringstream ss(line);
            vector<int> numbers;
            int n;
            bool valid = true;
            while (ss >> n) {
                if (n < 1 || n > static_cast<int>(questionBank.size())) {
                    valid = false;
                    break;
                }
                numbers.push_back(n);
            }

            if (valid && static_cast<int>(numbers.size()) == count) {
                for (int index : numbers) selected.push_back(questionBank[index - 1]);
                return selected;
            }
            cout << "Please enter exactly " << count
                 << " valid question number(s).\n";
        }
    }

    void runQuiz(const vector<shared_ptr<Question>>& questions,
                 bool useTimer, int timeLimitMinutes) {
        if (questions.empty()) {
            cout << "There are no questions to attempt.\n";
            return;
        }

        int totalMarks = 0;
        int score = 0;
        auto start = chrono::steady_clock::now();
        auto deadline = start + chrono::minutes(timeLimitMinutes);

        cout << "\nQuiz is starting. Good luck!\n";
        if (useTimer) {
            cout << "Time limit: " << timeLimitMinutes << " minute(s).\n";
            cout << "The deadline is checked after each submitted answer.\n";
        }

        for (size_t i = 0; i < questions.size(); ++i) {
            auto now = chrono::steady_clock::now();
            if (useTimer && now >= deadline) {
                cout << "\nTime is over. The remaining questions were not attempted.\n";
                break;
            }

            const auto& q = questions[i];
            totalMarks += q->getMarks();

            cout << "\nQuestion " << i + 1 << " (" << q->getMarks()
                 << " mark(s), " << q->typeName() << ")\n";
            q->display();

            string answer = readLine("Your answer: ");
            auto answerEnd = chrono::steady_clock::now();

            if (useTimer && answerEnd > deadline) {
                cout << "Your answer was submitted after the deadline and was not counted.\n";
                // Do not continue accepting answers after the deadline.
                break;
            }

            if (q->checkAnswer(answer)) {
                cout << "Correct!\n";
                score += q->getMarks();
            } else {
                cout << "Incorrect.\n";
            }
        }

        showScore(score, totalMarks);
    }

    void generalQuizPortal() {
        cout << "\n========== GENERAL QUIZ PORTAL ==========\n";
        cout << "This portal uses the sample general-knowledge / OOP questions.\n";
        vector<shared_ptr<Question>> generalQuestions;
        size_t count = min<size_t>(3, questionBank.size());
        for (size_t i = 0; i < count; ++i) generalQuestions.push_back(questionBank[i]);
        runQuiz(generalQuestions, false, 0);
    }

    void liveExamRoom() {
        if (!teacherLogin()) return;

        cout << "\n========== LIVE EXAM ROOM ==========\n";
        cout << "Teacher: select the questions for this exam.\n";
        vector<shared_ptr<Question>> examQuestions = selectQuestions();
        if (examQuestions.empty()) return;

        int minutes = readInt("Set exam time in minutes (1-180): ", 1, 180);
        string roomName = readLine("Enter a room name/code: ");

        cout << "\nRoom '" << roomName << "' is ready.\n";
        cout << "Share the room code with students: " << roomName << "\n";
        cout << "In this console demo, students take turns on this computer.\n";

        int students = readInt("How many students will take this exam? (1-50): ", 1, 50);
        for (int i = 0; i < students; ++i) {
            cout << "\n========== STUDENT " << i + 1 << " ==========\n";
            string studentName = readLine("Enter student name: ");
            cout << "Starting exam for " << studentName << "...\n";
            runQuiz(examQuestions, true, minutes);
            cout << "Exam finished for " << studentName << ".\n";
        }
    }

public:
    QuizApp() { addSampleQuestions(); }

    void run() {
        while (true) {
            cout << "\n========================================\n";
            cout << "             MINI QUIZ APP\n";
            cout << "========================================\n";
            cout << "Welcome! Choose what you want to do.\n";
            cout << "1. General Quiz Portal - take a ready-made quiz\n";
            cout << "2. Teacher Question Maker Portal - create questions\n";
            cout << "3. Live Exam Room Portal - teacher starts a timed exam\n";
            cout << "4. Exit\n";
            cout << "----------------------------------------\n";

            int choice = readInt("Type 1, 2, 3, or 4, then press Enter: ", 1, 4);
            if (choice == 1) generalQuizPortal();
            else if (choice == 2) teacherPortal();
            else if (choice == 3) liveExamRoom();
            else {
                cout << "Thank you for using Mini Quiz App!\n";
                break;
            }
        }
    }
};

int main() {
    // Keep standard console input/output synchronized for reliable menu display.
    QuizApp app;
    app.run();
    return 0;
}
