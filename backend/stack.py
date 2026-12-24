# Simple LIFO (Last-In, First-Out) stack used by the Reverse and DFS solvers.
# Why a Stack?
# - Reverse solver pushes scramble moves in order, then pops them from the top
#   so the most recent move is undone first.
# - DFS solver pushes each tried move onto the path stack and pops it when backtracking.
# Time complexity: push, pop, peek, isEmpty, getSize are all O(1) using the list end as top.
class Stack:
    def __init__(self):
        # items[-1] is the top of the stack; items[0] is the bottom
        self.items = []

    # Push a new item onto the top of the stack - O(1)
    def push(self, item):
        self.items.append(item)

    # Remove and return the top item (raises IndexError if empty) - O(1)
    def pop(self):
        if self.isEmpty():
            raise IndexError("Cannot pop from an empty stack")
        return self.items.pop()

    # Read the top item without removing it - O(1)
    def peek(self):
        if self.isEmpty():
            raise IndexError("Cannot peek at an empty stack")
        return self.items[-1]

    # Return True when no items are stored - O(1)
    def isEmpty(self):
        return len(self.items) == 0

    # Return how many items are currently on the stack - O(1)
    def getSize(self):
        return len(self.items)

    # Empty the stack completely - O(1)
    def clear(self):
        self.items = []

    # Return a shallow copy from bottom to top so callers cannot mutate self.items - O(n)
    def toList(self):
        return list(self.items)


if __name__ == "__main__":
    s = Stack()
    assert s.isEmpty()
    assert s.getSize() == 0

    s.push("U")
    s.push("R")
    s.push("F")
    assert not s.isEmpty()
    assert s.getSize() == 3
    assert s.peek() == "F"
    assert s.toList() == ["U", "R", "F"]

    assert s.pop() == "F"
    assert s.pop() == "R"
    assert s.toList() == ["U"]
    assert s.getSize() == 1

    s.clear()
    assert s.isEmpty()

    try:
        s.pop()
        raise AssertionError("Expected IndexError on empty pop")
    except IndexError:
        pass

    print("Stack checks OK")
